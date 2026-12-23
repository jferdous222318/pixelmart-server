import cors from "cors";
import express from "express";
import { env } from "./config/env.js";
import { errorHandler, notFound } from "./middlewares/errorHandler.js";
import { healthRouter } from "./modules/health/health.route.js";

const app = express();

app.use(cors({ origin: env.CLIENT_URL, credentials: true }));
app.use(express.json({ limit: "1mb" }));

app.get("/", (_req, res) => {
  res.json({ success: true, message: "Welcome to PixelMart API" });
});
app.use("/api/health", healthRouter);

app.use(notFound);
app.use(errorHandler);

export default app;