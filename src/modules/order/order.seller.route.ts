import { Router } from "express";
import { db } from "../../config/db.js";
import { verifySeller, verifyToken } from "../../middlewares/auth.middleware.js";
import { pageMeta, pageSchema } from "../../utils/pagination.js";
import { toObjectId } from "../../utils/toObjectId.js";

export const sellerSalesRouter = Router();
sellerSalesRouter.use(verifyToken, verifySeller);

// One row per sold product, from paid orders only
sellerSalesRouter.get("/", async (req, res) => {
  const { page, limit } = pageSchema.parse(req.query);
  const sellerId = toObjectId(req.user!.id);

  const [result] = await db
    .collection("orders")
    .aggregate([
      { $match: { paymentStatus: "paid", "items.sellerId": sellerId } },
      { $unwind: "$items" },
      { $match: { "items.sellerId": sellerId } },
      { $sort: { paidAt: -1, "items.productId": 1 } },
      {
        $facet: {
          data: [
            { $skip: (page - 1) * limit },
            { $limit: limit },
            {
              $project: {
                _id: 0, orderId: "$_id", productId: "$items.productId", product: "$items.name",
                paidAt: 1, quantity: { $literal: 1 }, gross: "$items.price",
                commission: "$items.commission", net: "$items.sellerEarning",
              },
            },
          ],
          totals: [
            {
              $group: {
                _id: null, count: { $sum: 1 }, gross: { $sum: "$items.price" },
                commission: { $sum: "$items.commission" }, net: { $sum: "$items.sellerEarning" },
              },
            },
          ],
        },
      },
    ])
    .toArray();

  const { count = 0, gross = 0, commission = 0, net = 0 } = result?.totals[0] ?? {};
  res.json({
    success: true,
    data: { rows: result?.data ?? [], totals: { gross, commission, net } },
    meta: pageMeta(count, page, limit),
  });
});