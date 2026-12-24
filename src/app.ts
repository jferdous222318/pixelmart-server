import { toNodeHandler } from "better-auth/node";
import cors from "cors";
import express from "express";
import { env } from "./config/env.js";
import { auth } from "./lib/auth.js";
import { errorHandler, notFound } from "./middlewares/errorHandler.js";
import { categoryRouter } from "./modules/category/category.route.js";
import { healthRouter } from "./modules/health/health.route.js";
import { adminProductRouter } from "./modules/product/product.admin.route.js";
import { productRouter } from "./modules/product/product.route.js";
import { sellerProductRouter } from "./modules/product/product.seller.route.js";
import { userRouter } from "./modules/user/user.route.js";
import { adminApplicationRouter } from "./modules/seller/application.admin.route.js";
import { applicationRouter } from "./modules/seller/application.route.js";
import { adminUserRouter } from "./modules/user/user.admin.route.js";
import { reviewRouter } from "./modules/review/review.route.js";

const app = express();

app.use(cors({ origin: env.CLIENT_URL, credentials: true }));
// Must stay above express.json()
app.all("/api/auth/{*any}", toNodeHandler(auth));
app.use(express.json({ limit: "1mb" }));

app.get("/", (_req, res) => {
  res.json({ success: true, message: "Welcome to PixelMart API" });
});
app.use("/api/health", healthRouter);
app.use("/api/users", userRouter);
app.use("/api/categories", categoryRouter);
app.use("/api/products", productRouter);
app.use("/api/seller/products", sellerProductRouter);
app.use("/api/admin/products", adminProductRouter);

app.use(notFound);
app.use(errorHandler);
app.use("/api/seller-applications", applicationRouter);
app.use("/api/admin/seller-applications", adminApplicationRouter);
app.use("/api/admin/users", adminUserRouter);
app.use("/api/reviews", reviewRouter);
export default app;
