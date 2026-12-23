import { fromNodeHeaders } from "better-auth/node";
import type { RequestHandler } from "express";
import { auth } from "../lib/auth.js";
import { AppError } from "../utils/AppError.js";

// Better Auth checks the signed session cookie and looks up the session in MongoDB
export const verifyToken: RequestHandler = async (req, _res, next) => {
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers),
  });

  if (!session) throw new AppError(401, "Please log in to continue");
  if (session.user.status === "blocked") {
    throw new AppError(403, "Your account is blocked");
  }

  req.user = session.user;
  next();
};

// Always use after verifyToken
const verifyRole =
  (role: "admin" | "seller" | "buyer"): RequestHandler =>
  (req, _res, next) => {
    if (req.user?.role !== role) {
      throw new AppError(403, "You do not have permission");
    }
    next();
  };

export const verifyAdmin = verifyRole("admin");
export const verifySeller = verifyRole("seller");
export const verifyBuyer = verifyRole("buyer");