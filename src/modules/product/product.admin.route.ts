import { Router } from "express";
import { z } from "zod";
import { verifyAdmin, verifyToken } from "../../middlewares/auth.middleware.js";
import { AppError } from "../../utils/AppError.js";
import { toObjectId } from "../../utils/toObjectId.js";
import { sendFile } from "../file/file.service.js";
import { products } from "./product.service.js";

const statusSchema = z
  .object({
    status: z.enum(["approved", "rejected", "archived"]),
    reason: z.string().trim().max(500).optional(),
  })
  .refine((body) => body.status !== "rejected" || body.reason, {
    message: "A rejection reason is required",
    path: ["reason"],
  });

const pageSchema = z.object({
  status: z.enum(["pending", "approved", "rejected", "archived"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export const adminProductRouter = Router();
adminProductRouter.use(verifyToken, verifyAdmin);

adminProductRouter.get("/", async (req, res) => {
  const { status, page, limit } = pageSchema.parse(req.query);
  const filter = status ? { status } : {};

  const [data, total] = await Promise.all([
    products
      .aggregate([
        { $match: filter },
        { $sort: { createdAt: -1 } },
        { $skip: (page - 1) * limit },
        { $limit: limit },
        { $lookup: { from: "user", localField: "sellerId", foreignField: "_id", as: "seller" } },
        { $lookup: { from: "categories", localField: "categoryId", foreignField: "_id", as: "category" } },
        { $addFields: { sellerName: { $first: "$seller.name" }, categoryName: { $first: "$category.name" } } },
        { $project: { seller: 0, category: 0, fileKey: 0 } },
      ])
      .toArray(),
    products.countDocuments(filter),
  ]);

  res.json({ success: true, data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } });
});
adminProductRouter.get("/:id/file", async (req, res) => {
  const product = await products.findOne({ _id: toObjectId(req.params.id) });
  if (!product) throw new AppError(404, "Product not found");
  await sendFile(product.fileKey, res);
});
adminProductRouter.patch("/:id/status", async (req, res) => {
  const { status, reason } = statusSchema.parse(req.body);
  const data = await products.findOneAndUpdate(
    { _id: toObjectId(req.params.id) },
    {
      $set: {
        status,
        rejectionReason: status === "rejected" ? reason : null,
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after", projection: { fileKey: 0 } },
  );
  if (!data) throw new AppError(404, "Product not found");
  res.json({ success: true, data });
});

adminProductRouter.delete("/:id", async (req, res) => {
  const result = await products.deleteOne({ _id: toObjectId(req.params.id), totalSales: 0 });
  if (!result.deletedCount) {
    throw new AppError(400, "Product not found or already sold. Archive it instead.");
  }
  res.json({ success: true, message: "Product deleted" });
});