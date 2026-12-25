import { Router } from "express";
import type { Document } from "mongodb";
import { db } from "../../config/db.js";
import { verifyToken } from "../../middlewares/auth.middleware.js";
import { AppError } from "../../utils/AppError.js";
import { toObjectId } from "../../utils/toObjectId.js";

export const userRouter = Router();

userRouter.get("/me", verifyToken, (req, res) => {
  res.json({ success: true, data: req.user });
});

// Public seller cards. Email and phone are never returned.
const findSellers = (filter: Document, limit: number) =>
  db.collection("user")
    .aggregate([
      { $match: { ...filter, role: "seller", status: "active" } },
      {
        $lookup: {
          from: "products", localField: "_id", foreignField: "sellerId", as: "products",
          pipeline: [{ $match: { status: "approved" } }, { $project: { totalSales: 1 } }],
        },
      },
      {
        $project: {
          name: 1, image: 1, bio: 1, createdAt: 1,
          storeName: "$sellerApplication.storeName",
          productCount: { $size: "$products" }, sales: { $sum: "$products.totalSales" },
        },
      },
      { $sort: { sales: -1, productCount: -1, _id: 1 } },
      { $limit: limit },
    ])
    .toArray();

userRouter.get("/sellers", async (_req, res) => {
  res.json({ success: true, data: await findSellers({}, 4) });
});

userRouter.get("/sellers/:id", async (req, res) => {
  const [data] = await findSellers({ _id: toObjectId(req.params.id) }, 1);
  if (!data) throw new AppError(404, "Seller not found");
  res.json({ success: true, data });
});