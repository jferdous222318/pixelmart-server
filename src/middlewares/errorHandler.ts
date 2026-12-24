import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import { AppError } from "../utils/AppError.js";

export const notFound: RequestHandler = (req, _res, next) => {
  next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  let statusCode: number = err.statusCode ?? err.status ?? 500;
  let message: string = err.message;

  if (err instanceof ZodError) {
    statusCode = 400;
    message = err.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join(", ");
  } else if (err.code === 11000) {
    statusCode = 409;
    message = "This already exists";
  }

  if (statusCode >= 500) {
    console.error(err);
    message = "Something went wrong";
  }

  res.status(statusCode).json({ success: false, message });
};