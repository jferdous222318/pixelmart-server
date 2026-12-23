import { Router } from "express";
import { verifyToken } from "../../middlewares/auth.middleware.js";

export const userRouter = Router();

userRouter.get("/me", verifyToken, (req, res) => {
  res.json({ success: true, data: req.user });
});