import { toNodeHandler } from "better-auth/node";
import cors from "cors";
import express from "express";
import { env } from "./config/env.js";
import { auth } from "./lib/auth.js";
import { errorHandler, notFound } from "./middlewares/errorHandler.js";
import { healthRouter } from "./modules/health/health.route.js";
import { userRouter } from "./modules/user/user.route.js";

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

app.use(notFound);
app.use(errorHandler);

export default app;