import { Router } from "express";
import { z } from "zod";
import { db } from "../../config/db.js";
import { verifyAdmin, verifyToken } from "../../middlewares/auth.middleware.js";
import { AppError } from "../../utils/AppError.js";
import { toObjectId } from "../../utils/toObjectId.js";

const users = db.collection("user");

const listSchema = z.object({
  status: z.enum(["pending", "approved", "rejected"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

const reviewSchema = z
  .object({
    status: z.enum(["approved", "rejected"]),
    reason: z.string().trim().max(500).optional(),
  })
  .refine((body) => body.status !== "rejected" || body.reason, {
    message: "A rejection reason is required",
    path: ["reason"],
  });

export const adminApplicationRouter = Router();
adminApplicationRouter.use(verifyToken, verifyAdmin);

adminApplicationRouter.get("/", async (req, res) => {
  const { status, page, limit } = listSchema.parse(req.query);
  const filter = { "sellerApplication.status": status ?? { $exists: true } };

  const [data, total] = await Promise.all([
    users
      .find(filter, { projection: { name: 1, email: 1, image: 1, status: 1, sellerApplication: 1 } })
      .sort({ "sellerApplication.submittedAt": -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    users.countDocuments(filter),
  ]);

  res.json({ success: true, data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } });
});

adminApplicationRouter.patch("/:userId", async (req, res) => {
  const { status, reason } = reviewSchema.parse(req.body);

  // One update changes the application and the role together
  const result = await users.updateOne(
    {
      _id: toObjectId(req.params.userId),
      role: "buyer",
      status: "active",
      "sellerApplication.status": "pending",
    },
    {
      $set: {
        "sellerApplication.status": status,
        "sellerApplication.rejectionReason": status === "rejected" ? reason : null,
        "sellerApplication.reviewedAt": new Date(),
        ...(status === "approved" && { role: "seller" }),
        updatedAt: new Date(),
      },
    },
  );
  if (!result.modifiedCount) {
    throw new AppError(404, "No pending application found for an active buyer");
  }
  res.json({ success: true, message: `Application ${status}` });
});