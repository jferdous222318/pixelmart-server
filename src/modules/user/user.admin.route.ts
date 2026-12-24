import { Router } from "express";
import { z } from "zod";
import { db } from "../../config/db.js";
import { verifyAdmin, verifyToken } from "../../middlewares/auth.middleware.js";
import { AppError } from "../../utils/AppError.js";
import { toObjectId } from "../../utils/toObjectId.js";

const users = db.collection("user");
const projection = { name: 1, email: 1, image: 1, role: 1, status: 1, createdAt: 1 };

const listSchema = z.object({
  search: z.string().trim().max(100).optional(),
  role: z.enum(["admin", "seller", "buyer"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export const adminUserRouter = Router();
adminUserRouter.use(verifyToken, verifyAdmin);

adminUserRouter.get("/", async (req, res) => {
  const { search, role, page, limit } = listSchema.parse(req.query);
  const regex = search && new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  const filter = {
    ...(role && { role }),
    ...(regex && { $or: [{ name: regex }, { email: regex }] }),
  };

  const [data, total] = await Promise.all([
    users.find(filter, { projection }).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).toArray(),
    users.countDocuments(filter),
  ]);

  res.json({ success: true, data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } });
});

adminUserRouter.get("/:id", async (req, res) => {
  const data = await users.findOne(
    { _id: toObjectId(req.params.id) },
    { projection: { ...projection, phone: 1, bio: 1, sellerApplication: 1 } },
  );
  if (!data) throw new AppError(404, "User not found");
  res.json({ success: true, data });
});

// Admins cannot change their own account, so one active admin always remains
async function updateUser(adminId: string, userId: unknown, changes: object) {
  const _id = toObjectId(userId);
  if (_id.toString() === adminId) {
    throw new AppError(400, "You cannot change your own role or status");
  }
  const user = await users.findOneAndUpdate(
    { _id },
    { $set: { ...changes, updatedAt: new Date() } },
    { returnDocument: "after", projection },
  );
  if (!user) throw new AppError(404, "User not found");
  return user;
}

adminUserRouter.patch("/:id/role", async (req, res) => {
  const body = z.object({ role: z.enum(["admin", "seller", "buyer"]) }).parse(req.body);
  res.json({ success: true, data: await updateUser(req.user!.id, req.params.id, body) });
});

adminUserRouter.patch("/:id/status", async (req, res) => {
  const body = z.object({ status: z.enum(["active", "blocked"]) }).parse(req.body);
  const user = await updateUser(req.user!.id, req.params.id, body);

  // Blocking also logs the user out everywhere
  if (body.status === "blocked") {
    await db.collection("session").deleteMany({ userId: user._id });
  }
  res.json({ success: true, data: user });
});