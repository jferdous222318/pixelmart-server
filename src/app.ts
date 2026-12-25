import { toNodeHandler } from "better-auth/node";
import cors from "cors";
import express from "express";
import { connectDB } from "./config/db.js";
import { env } from "./config/env.js";
import { auth } from "./lib/auth.js";
import { errorHandler, notFound } from "./middlewares/errorHandler.js";
import { categoryRouter } from "./modules/category/category.route.js";
import { fileRouter } from "./modules/file/file.route.js";
import { healthRouter } from "./modules/health/health.route.js";
import { adminOrderRouter, adminPaymentRouter } from "./modules/order/order.admin.route.js";
import { orderRouter } from "./modules/order/order.route.js";
import { sellerSalesRouter } from "./modules/order/order.seller.route.js";
import { stripeWebhook } from "./modules/order/payment.service.js";
import { adminProductRouter } from "./modules/product/product.admin.route.js";
import { productRouter } from "./modules/product/product.route.js";
import { sellerProductRouter } from "./modules/product/product.seller.route.js";
import { reviewRouter } from "./modules/review/review.route.js";
import { adminApplicationRouter } from "./modules/seller/application.admin.route.js";
import { applicationRouter } from "./modules/seller/application.route.js";
import { adminUserRouter } from "./modules/user/user.admin.route.js";
import { userRouter } from "./modules/user/user.route.js";
import { dashboardRouter } from "./modules/dashboard/dashboard.route.js";
import { aiRouter } from "./modules/ai/ai.route.js";

const app = express();

app.use(cors({ origin: env.CLIENT_URL, credentials: true }));
// Every API request makes sure the database is connected first
app.use("/api", async (_req, _res, next) => {
  await connectDB();
  next();
});
// These two must stay above express.json()
app.all("/api/auth/{*any}", toNodeHandler(auth));
app.post("/api/payments/webhook", express.raw({ type: "application/json" }), stripeWebhook);

app.use(express.json({ limit: "1mb" }));

app.get("/", (_req, res) => {
  res.json({ success: true, message: "Welcome to PixelMart API" });
});

app.use("/api/health", healthRouter);
app.use("/api/users", userRouter);
app.use("/api/categories", categoryRouter);
app.use("/api/products", productRouter);
app.use("/api/files", fileRouter);
app.use("/api/seller/products", sellerProductRouter);
app.use("/api/admin/products", adminProductRouter);
app.use("/api/seller-applications", applicationRouter);
app.use("/api/admin/seller-applications", adminApplicationRouter);
app.use("/api/admin/users", adminUserRouter);
app.use("/api/reviews", reviewRouter);
app.use("/api/orders", orderRouter);
app.use("/api/seller/sales", sellerSalesRouter);
app.use("/api/admin/orders", adminOrderRouter);
app.use("/api/admin/payments", adminPaymentRouter);
app.use("/api/dashboard", dashboardRouter);
app.use("/api/ai", aiRouter);

// These two must stay last
app.use(notFound);
app.use(errorHandler);

export default app;