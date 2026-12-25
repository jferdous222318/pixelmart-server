import express, { Router } from "express";
import { verifySeller, verifyToken } from "../../middlewares/auth.middleware.js";
import { AppError } from "../../utils/AppError.js";
import { MAX_FILE_SIZE, saveFile } from "./file.service.js";

export const fileRouter = Router();

// The browser sends the raw file, with its name in the query string
fileRouter.post(
  "/",
  verifyToken,
  verifySeller,
  express.raw({ type: () => true, limit: MAX_FILE_SIZE }),
  async (req, res) => {
    const name = req.query.name;
    if (typeof name !== "string" || name.length > 200) throw new AppError(400, "File name is required");
    if (!Buffer.isBuffer(req.body) || !req.body.length) throw new AppError(400, "The file is empty");

    const data = await saveFile(name, req.body, req.user!.id);
    res.status(201).json({ success: true, data });
  },
);