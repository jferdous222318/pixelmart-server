import { Router } from "express";
import type { Document } from "mongodb";
import { z } from "zod";
import { db } from "../../config/db.js";
import { verifyAdmin, verifyBuyer, verifySeller, verifyToken } from "../../middlewares/auth.middleware.js";
import { pageMeta, pageSchema } from "../../utils/pagination.js";
import { AppError } from "../../utils/AppError.js";
import { toObjectId } from "../../utils/toObjectId.js";

const reviews = db.collection("reviews");
const schema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(5).max(1000),
});
const listSchema = pageSchema.extend({
  rating: z.coerce.number().int().min(1).max(5).optional(),
  product: z.string().optional(),
});

// Reviews with reviewer and product names, newest first
async function findReviews(filter: Document, page: number, limit: number) {
  const [data, total] = await Promise.all([
    reviews
      .aggregate([
        { $match: filter },
        { $sort: { createdAt: -1 } },
        { $skip: (page - 1) * limit },
        { $limit: limit },
        { $lookup: { from: "user", localField: "buyerId", foreignField: "_id", as: "buyer" } },
        { $lookup: { from: "products", localField: "productId", foreignField: "_id", as: "product" } },
        { $addFields: { reviewer: { $first: "$buyer.name" }, productName: { $first: "$product.name" } } },
        { $project: { buyer: 0, product: 0, buyerId: 0 } },
      ])
      .toArray(),
    reviews.countDocuments(filter),
  ]);
  return { data, meta: pageMeta(total, page, limit) };
}
async function updateRating(productId: unknown) {
  const [stats] = await reviews
    .aggregate([
      { $match: { productId, isRemoved: false } },
      { $group: { _id: null, average: { $avg: "$rating" }, count: { $sum: 1 } } },
    ])
    .toArray();
  await db.collection("products").updateOne(
    { _id: toObjectId(String(productId)) },
    { $set: { ratingAverage: stats?.average ?? 0, ratingCount: stats?.count ?? 0 } },
  );
}

export const reviewRouter = Router();

reviewRouter.get("/product/:productId", async (req, res) => {
  const data = await reviews
    .aggregate([
      { $match: { productId: toObjectId(req.params.productId), isRemoved: false } },
      { $sort: { createdAt: -1 } },
      { $lookup: { from: "user", localField: "buyerId", foreignField: "_id", as: "buyer" } },
      { $project: { rating: 1, comment: 1, createdAt: 1, reviewer: { $first: "$buyer.name" } } },
    ])
    .toArray();
  res.json({ success: true, data });
});

reviewRouter.get("/latest", async (_req, res) => {
  const { data } = await findReviews({ isRemoved: false }, 1, 6);
  res.json({ success: true, data });
});

reviewRouter.get("/mine", verifyToken, verifyBuyer, async (req, res) => {
  const { data } = await findReviews({ buyerId: toObjectId(req.user!.id) }, 1, 100);
  res.json({ success: true, data });
});

reviewRouter.get("/seller", verifyToken, verifySeller, async (req, res) => {
  const { page, limit, rating, product } = listSchema.parse(req.query);
  const productIds = await db
    .collection("products")
    .distinct("_id", { sellerId: toObjectId(req.user!.id), ...(product && { _id: toObjectId(product) }) });
  const filter = { isRemoved: false, productId: { $in: productIds }, ...(rating && { rating }) };
  res.json({ success: true, ...(await findReviews(filter, page, limit)) });
});

reviewRouter.get("/", verifyToken, verifyAdmin, async (req, res) => {
  const { page, limit } = listSchema.parse(req.query);
  res.json({ success: true, ...(await findReviews({ isRemoved: false }, page, limit)) });
});

reviewRouter.post("/", verifyToken, verifyBuyer, async (req, res) => {
  const body = schema.extend({ productId: z.string() }).parse(req.body);
  const productId = toObjectId(body.productId);
  const buyerId = toObjectId(req.user!.id);

  const paid = await db.collection("orders").findOne({
    buyerId, paymentStatus: "paid", "items.productId": productId,
  });
  if (!paid) throw new AppError(403, "You can only review products you bought");

  // The unique index allows one review per buyer and product
  const review = { ...body, productId, buyerId, isRemoved: false, createdAt: new Date() };
  await reviews.insertOne(review);
  await updateRating(productId);
  res.status(201).json({ success: true, data: review });
});

reviewRouter.patch("/:id", verifyToken, verifyBuyer, async (req, res) => {
  const review = await reviews.findOneAndUpdate(
    { _id: toObjectId(req.params.id), buyerId: toObjectId(req.user!.id), isRemoved: false },
    { $set: { ...schema.parse(req.body), updatedAt: new Date() } },
    { returnDocument: "after" },
  );
  if (!review) throw new AppError(404, "Review not found");
  await updateRating(review.productId);
  res.json({ success: true, data: review });
});

reviewRouter.delete("/:id", verifyToken, verifyBuyer, async (req, res) => {
  const review = await reviews.findOneAndDelete({
    _id: toObjectId(req.params.id), buyerId: toObjectId(req.user!.id), isRemoved: false,
  });
  if (!review) throw new AppError(404, "Review not found");
  await updateRating(review.productId);
  res.json({ success: true, message: "Review deleted" });
});

reviewRouter.patch("/:id/remove", verifyToken, verifyAdmin, async (req, res) => {
  const { reason } = z.object({ reason: z.string().trim().min(5).max(500) }).parse(req.body);
  const review = await reviews.findOneAndUpdate(
    { _id: toObjectId(req.params.id) },
    { $set: { isRemoved: true, moderationReason: reason } },
  );
  if (!review) throw new AppError(404, "Review not found");
  await updateRating(review.productId);
  res.json({ success: true, message: "Review removed" });
});