import { extname } from "node:path";
import type { Response } from "express";
import { GridFSBucket } from "mongodb";
import { db } from "../../config/db.js";
import { AppError } from "../../utils/AppError.js";
import { toObjectId } from "../../utils/toObjectId.js";
import { fileTypes } from "../product/product.validation.js";

export const MAX_FILE_SIZE = 4 * 1024 * 1024; // 4 MB

// Private storage inside MongoDB. Files have no public URL.
const bucket = new GridFSBucket(db, { bucketName: "productFiles" });

export async function saveFile(name: string, content: Buffer, sellerId: string) {
  const fileType = fileTypes.find((type) => `.${type.toLowerCase()}` === extname(name).toLowerCase());
  if (!fileType) throw new AppError(400, `Allowed file types: ${fileTypes.join(", ")}`);

  const upload = bucket.openUploadStream(name, { metadata: { sellerId, fileType } });
  await new Promise<void>((resolve, reject) => {
    upload.once("finish", () => resolve());
    upload.once("error", reject);
    upload.end(content);
  });
  return { fileKey: upload.id.toString(), fileName: name, fileType, fileSize: content.length };
}

// Type and size are read from storage, so a seller cannot fake them
export async function findSellerFile(fileKey: string, sellerId: string) {
  const [file] = await bucket
    .find({ _id: toObjectId(fileKey), "metadata.sellerId": sellerId })
    .toArray();
  if (!file) throw new AppError(400, "Please upload the product file again");
  return { fileType: file.metadata!.fileType as string, fileSize: file.length };
}

export async function sendFile(fileKey: string, res: Response) {
  const [file] = await bucket.find({ _id: toObjectId(fileKey) }).toArray();
  if (!file) throw new AppError(404, "File not found");

  res.attachment(file.filename);
  res.type("application/octet-stream");
  res.setHeader("Content-Length", file.length);
  bucket.openDownloadStream(file._id).on("error", () => res.destroy()).pipe(res);
}