import { Router } from "express";
import type { Document } from "mongodb";
import { z } from "zod";
import { db } from "../../config/db.js";
import { verifyAdmin, verifyToken } from "../../middlewares/auth.middleware.js";
import { escapeRegex, pageMeta, pageSchema } from "../../utils/pagination.js";

const listSchema = pageSchema.extend({ search: z.string().trim().max(100).optional() });

const joinBuyer: Document[] = [
  { $lookup: { from: "user", localField: "buyerId", foreignField: "_id", as: "buyer" } },
  { $addFields: { buyerName: { $first: "$buyer.name" }, buyerEmail: { $first: "$buyer.email" } } },
  { $project: { buyer: 0 } },
];

async function findPage(name: string, filter: Document, sort: Document, page: number, limit: number) {
  const [data, total] = await Promise.all([
    db.collection(name)
      .aggregate([{ $match: filter }, { $sort: sort }, { $skip: (page - 1) * limit }, { $limit: limit }, ...joinBuyer])
      .toArray(),
    db.collection(name).countDocuments(filter),
  ]);
  return { data, meta: pageMeta(total, page, limit) };
}

// Read only: there is no route that lets an admin mark an order as paid
export const adminOrderRouter = Router();
adminOrderRouter.use(verifyToken, verifyAdmin);

adminOrderRouter.get("/", async (req, res) => {
  const { search, status, page, limit } = listSchema
    .extend({ status: z.enum(["pending", "completed", "cancelled"]).optional() })
    .parse(req.query);

  const filter: Document = status ? { status } : {};
  if (search) {
    const text = escapeRegex(search);
    const buyers = await db.collection("user").distinct("_id", { email: new RegExp(text, "i") });
    filter.$or = [
      { buyerId: { $in: buyers } },
      { $expr: { $regexMatch: { input: { $toString: "$_id" }, regex: text, options: "i" } } },
    ];
  }
  res.json({ success: true, ...(await findPage("orders", filter, { createdAt: -1 }, page, limit)) });
});

export const adminPaymentRouter = Router();
adminPaymentRouter.use(verifyToken, verifyAdmin);

adminPaymentRouter.get("/", async (req, res) => {
  const { search, status, page, limit } = listSchema
    .extend({ status: z.enum(["paid", "cancelled"]).optional() })
    .parse(req.query);

  const filter: Document = status ? { status } : {};
  if (search) filter.transactionId = new RegExp(escapeRegex(search), "i");
  res.json({ success: true, ...(await findPage("payments", filter, { validatedAt: -1 }, page, limit)) });
});