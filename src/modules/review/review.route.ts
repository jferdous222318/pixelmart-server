import { Router } from "express";
import { z } from "zod";
import { db } from "../../config/db.js";
import { verifyAdmin, verifyBuyer, verifyToken } from "../../middlewares/auth.middleware.js";
import { AppError } from "../../utils/AppError.js";
import { toObjectId } from "../../utils/toObjectId.js";

const reviews = db.collection("reviews");
const schema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(5).max(1000),
});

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

reviewRouter.get("/mine", verifyToken, verifyBuyer, async (req, res) => {
  const data = await reviews.find({ buyerId: toObjectId(req.user!.id) }).sort({ createdAt: -1 }).toArray();
  res.json({ success: true, data });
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