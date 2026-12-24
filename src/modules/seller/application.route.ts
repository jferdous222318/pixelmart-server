import { Router } from "express";
import { z } from "zod";
import { db } from "../../config/db.js";
import { verifyBuyer, verifyToken } from "../../middlewares/auth.middleware.js";
import { AppError } from "../../utils/AppError.js";
import { toObjectId } from "../../utils/toObjectId.js";

const users = db.collection("user");

const schema = z.object({
  storeName: z.string().trim().min(3).max(60),
  storeDescription: z.string().trim().min(30).max(1000),
  phone: z.string().trim().min(7).max(20),
  portfolioUrl: z.url({ protocol: /^https?$/ }).optional(),
});

export const applicationRouter = Router();
applicationRouter.use(verifyToken);

applicationRouter.get("/me", async (req, res) => {
  const user = await users.findOne({ _id: toObjectId(req.user!.id) });
  res.json({ success: true, data: user?.sellerApplication ?? null });
});

applicationRouter.post("/", verifyBuyer, async (req, res) => {
  const application = {
    ...schema.parse(req.body),
    status: "pending",
    rejectionReason: null,
    submittedAt: new Date(),
  };

  // Only allowed with no application, or after a rejection
  const result = await users.updateOne(
    {
      _id: toObjectId(req.user!.id),
      "sellerApplication.status": { $nin: ["pending", "approved"] },
    },
    { $set: { sellerApplication: application } },
  );
  if (!result.modifiedCount) {
    throw new AppError(409, "You have already submitted an application");
  }
  res.status(201).json({ success: true, data: application });
});