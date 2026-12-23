import { Router } from "express";
import { db } from "../../config/db.js";
import { AppError } from "../../utils/AppError.js";

export const healthRouter = Router();

healthRouter.get("/", async (_req, res) => {
  try {
    await db.command({ ping: 1 });
  } catch {
    throw new AppError(503, "Database unavailable");
  }
  res.json({ success: true, message: "PixelMart API is healthy" });
});