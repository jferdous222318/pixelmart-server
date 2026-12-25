import { Router } from "express";
import { db } from "../../config/db.js";
import { verifySeller, verifyToken } from "../../middlewares/auth.middleware.js";
import { AppError } from "../../utils/AppError.js";
import { toObjectId } from "../../utils/toObjectId.js";
import { findSellerFile } from "../file/file.service.js";
import { products } from "./product.service.js";
import { productSchema } from "./product.validation.js";

// Validates the category, price and file, and calculates the selling price
async function prepare(input: unknown, sellerId: string) {
  const body = productSchema.parse(input);
  const categoryId = toObjectId(body.categoryId);

  if (!(await db.collection("categories").findOne({ _id: categoryId, isActive: true }))) {
    throw new AppError(400, "Please choose an active category");
  }
  if (body.discountPrice !== null && body.discountPrice >= body.price) {
    throw new AppError(400, "Discount price must be lower than the regular price");
  }
  const file = await findSellerFile(body.fileKey, sellerId);
  return { ...body, ...file, categoryId, finalPrice: body.discountPrice ?? body.price };
}

export const sellerProductRouter = Router();
sellerProductRouter.use(verifyToken, verifySeller);

sellerProductRouter.get("/", async (req, res) => {
  const data = await products
    .aggregate([
      { $match: { sellerId: toObjectId(req.user!.id) } },
      { $sort: { createdAt: -1 } },
      { $lookup: { from: "categories", localField: "categoryId", foreignField: "_id", as: "category" } },
      { $addFields: { categoryName: { $first: "$category.name" } } },
      { $project: { category: 0 } },
    ])
    .toArray();
  res.json({ success: true, data });
});

sellerProductRouter.get("/:id", async (req, res) => {
  const data = await products.findOne({
    _id: toObjectId(req.params.id), sellerId: toObjectId(req.user!.id),
  });
  if (!data) throw new AppError(404, "Product not found");
  res.json({ success: true, data });
});

sellerProductRouter.post("/", async (req, res) => {
  const now = new Date();
  const product = {
    ...(await prepare(req.body, req.user!.id)),
    sellerId: toObjectId(req.user!.id),
    status: "pending",
    rejectionReason: null,
    totalSales: 0,
    ratingAverage: 0,
    ratingCount: 0,
    createdAt: now,
    updatedAt: now,
  };
  const { insertedId } = await products.insertOne(product);
  res.status(201).json({ success: true, data: { ...product, _id: insertedId } });
});

// Send the full product form. Any change except price needs approval again.
sellerProductRouter.put("/:id", async (req, res) => {
  const filter = { _id: toObjectId(req.params.id), sellerId: toObjectId(req.user!.id) };
  const old = await products.findOne(filter);
  if (!old) throw new AppError(404, "Product not found");

  const next = await prepare(req.body, req.user!.id);
  const reviewFields = [
    "name", "categoryId", "shortDescription", "description",
    "thumbnail", "previewImages", "fileKey", "fileType", "fileSize", "tags",
  ] as const;
  const needsReview =
    old.status !== "approved" ||
    reviewFields.some((key) => String(old[key]) !== String(next[key]));

  const data = await products.findOneAndUpdate(
    filter,
    {
      $set: {
        ...next,
        updatedAt: new Date(),
        ...(needsReview && { status: "pending", rejectionReason: null }),
      },
    },
    { returnDocument: "after" },
  );
  res.json({ success: true, data });
});

sellerProductRouter.delete("/:id", async (req, res) => {
  const result = await products.updateOne(
    { _id: toObjectId(req.params.id), sellerId: toObjectId(req.user!.id) },
    { $set: { status: "archived", updatedAt: new Date() } },
  );
  if (!result.matchedCount) throw new AppError(404, "Product not found");
  res.json({ success: true, message: "Product archived" });
});