import { Router } from "express";
import { z } from "zod";
import { db } from "../../config/db.js";
import { verifyAdmin, verifyToken } from "../../middlewares/auth.middleware.js";
import { AppError } from "../../utils/AppError.js";
import { toObjectId } from "../../utils/toObjectId.js";

const categories = db.collection("categories");

const schema = z.object({
  name: z.string().trim().min(2).max(50),
  isActive: z.boolean().default(true),
});

const toSlug = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export const categoryRouter = Router();

categoryRouter.get("/", async (_req, res) => {
  const data = await categories.find({ isActive: true }).sort({ name: 1 }).toArray();
  res.json({ success: true, data });
});

categoryRouter.post("/", verifyToken, verifyAdmin, async (req, res) => {
  const body = schema.parse(req.body);
  const category = { ...body, slug: toSlug(body.name), createdAt: new Date() };
  const { insertedId } = await categories.insertOne(category);
  res.status(201).json({ success: true, data: { ...category, _id: insertedId } });
});

categoryRouter.patch("/:id", verifyToken, verifyAdmin, async (req, res) => {
  const { isActive } = z.object({ isActive: z.boolean() }).parse(req.body);
  const data = await categories.findOneAndUpdate(
    { _id: toObjectId(req.params.id) },
    { $set: { isActive } },
    { returnDocument: "after" },
  );
  if (!data) throw new AppError(404, "Category not found");
  res.json({ success: true, data });
});