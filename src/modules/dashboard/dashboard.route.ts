import { Router } from "express";
import type { Document } from "mongodb";
import { db } from "../../config/db.js";
import { verifyAdmin, verifyBuyer, verifySeller, verifyToken } from "../../middlewares/auth.middleware.js";
import { toObjectId } from "../../utils/toObjectId.js";

const run = (name: string, pipeline: Document[]) => db.collection(name).aggregate(pipeline).toArray();
const month = { $dateToString: { format: "%Y-%m", date: "$paidAt", timezone: "Asia/Dhaka" } };
const countBy = (field: string | object) => [{ $group: { _id: field, count: { $sum: 1 } } }];

export const dashboardRouter = Router();
dashboardRouter.use(verifyToken);

dashboardRouter.get("/buyer", verifyBuyer, async (req, res) => {
  const buyerId = toObjectId(req.user!.id);
  const [[totals], reviews, recent, downloads] = await Promise.all([
    run("orders", [
      { $match: { buyerId, paymentStatus: "paid" } },
      { $group: { _id: null, purchases: { $sum: 1 }, spent: { $sum: "$total" }, downloads: { $sum: { $size: "$items" } } } },
    ]),
    db.collection("reviews").countDocuments({ buyerId, isRemoved: false }),
    db.collection("orders").find({ buyerId, paymentStatus: "paid" }).sort({ paidAt: -1 }).limit(5).toArray(),
    run("orders", [
      { $match: { buyerId, paymentStatus: "paid" } },
      { $unwind: "$items" },
      { $match: { "items.downloadedAt": { $exists: true } } },
      { $sort: { "items.downloadedAt": -1 } },
      { $limit: 5 },
      { $project: { _id: "$items.productId", name: "$items.name", downloadedAt: "$items.downloadedAt" } },
    ]),
  ]);
  res.json({ success: true, data: { purchases: 0, spent: 0, downloads: 0, ...totals, reviews, recent, recentDownloads: downloads } });
});
dashboardRouter.get("/seller", verifySeller, async (req, res) => {
  const sellerId = toObjectId(req.user!.id);
  const sold = [
    { $match: { paymentStatus: "paid", "items.sellerId": sellerId } },
    { $unwind: "$items" },
    { $match: { "items.sellerId": sellerId } },
  ];
  const sums = { sales: { $sum: 1 }, gross: { $sum: "$items.price" }, earnings: { $sum: "$items.sellerEarning" } };
  const [statuses, [totals], monthly, best, [rating]] = await Promise.all([
    run("products", [{ $match: { sellerId } }, ...countBy("$status")]),
    run("orders", [...sold, { $group: { _id: null, ...sums } }]),
    run("orders", [...sold, { $group: { _id: month, ...sums } }, { $sort: { _id: 1 } }]),
    run("orders", [...sold, { $group: { _id: "$items.productId", name: { $first: "$items.name" }, ...sums } }, { $sort: { sales: -1 } }, { $limit: 5 }]),
    run("products", [
      { $match: { sellerId, ratingCount: { $gt: 0 } } },
      { $group: { _id: null, points: { $sum: { $multiply: ["$ratingAverage", "$ratingCount"] } }, count: { $sum: "$ratingCount" } } },
    ]),
  ]);
  res.json({
    success: true,
    data: { sales: 0, gross: 0, earnings: 0, ...totals, statuses, monthly, best, rating: rating ? rating.points / rating.count : 0 },
  });
});

dashboardRouter.get("/admin", verifyAdmin, async (_req, res) => {
  const paid = { $match: { paymentStatus: "paid" } };
  const [roles, statuses, orders, [revenue], monthly, registrations, categories] = await Promise.all([
    run("user", countBy("$role")),
    run("products", countBy("$status")),
    db.collection("orders").countDocuments(),
    run("orders", [paid, { $group: { _id: null, gross: { $sum: "$total" } } }]),
    run("orders", [paid, { $group: { _id: month, sales: { $sum: 1 }, revenue: { $sum: "$total" } } }, { $sort: { _id: 1 } }]),
    run("user", [...countBy({ $dateToString: { format: "%Y-%m", date: "$createdAt" } }), { $sort: { _id: 1 } }]),
    run("products", [
      ...countBy("$categoryId"),
      { $lookup: { from: "categories", localField: "_id", foreignField: "_id", as: "category" } },
      { $project: { count: 1, name: { $first: "$category.name" } } },
    ]),
  ]);
  res.json({
    success: true,
    data: { roles, statuses, orders, revenue: revenue?.gross ?? 0, monthly, registrations, categories },
  });
});