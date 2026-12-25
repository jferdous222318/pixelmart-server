import { Router } from "express";
import { z } from "zod";
import { db } from "../../config/db.js";
import { env } from "../../config/env.js";
import { verifyBuyer, verifyToken } from "../../middlewares/auth.middleware.js";
import { AppError } from "../../utils/AppError.js";
import { toObjectId } from "../../utils/toObjectId.js";
import { sendFile } from "../file/file.service.js";
import { getActiveSellerIds, products } from "../product/product.service.js";
import { cancelOrder, fulfilOrder, stripe } from "./payment.service.js";

const orders = db.collection("orders");
const cents = (n: number) => Math.round(n * 100);

export const orderRouter = Router();
orderRouter.use(verifyToken, verifyBuyer);

// Prices always come from the database, never from the client
orderRouter.post("/checkout", async (req, res) => {
  const { productIds } = z.object({ productIds: z.array(z.string()).min(1).max(20) }).parse(req.body);
  const ids = [...new Set(productIds)].map(toObjectId);
  const buyerId = toObjectId(req.user!.id);

  const found = await products
    .find({ _id: { $in: ids }, status: "approved", sellerId: { $in: await getActiveSellerIds() } })
    .toArray();
  if (found.length !== ids.length) throw new AppError(400, "A product is no longer available");
  if (await orders.findOne({ buyerId, paymentStatus: "paid", "items.productId": { $in: ids } })) {
    throw new AppError(409, "You already own one of these products");
  }

  const items = found.map((p) => {
    const price = cents(p.finalPrice) / 100;
    const commission = Math.round(cents(price) * 0.1) / 100;
    return {
      productId: p._id, sellerId: p.sellerId, name: p.name, price,
      regularPrice: p.price, commission, sellerEarning: (cents(price) - cents(commission)) / 100,
    };
  });
  const subtotal = items.reduce((sum, i) => sum + cents(i.regularPrice), 0) / 100;
  const total = items.reduce((sum, i) => sum + cents(i.price), 0) / 100;

  const { insertedId } = await orders.insertOne({
    buyerId, items, subtotal, total, discount: (cents(subtotal) - cents(total)) / 100,
    status: "pending", paymentStatus: "unpaid", createdAt: new Date(),
  });

  const checkout = await stripe.checkout.sessions.create({
    mode: "payment",
    customer_email: req.user!.email,
    line_items: items.map((i) => ({
      quantity: 1,
      price_data: { currency: "usd", unit_amount: cents(i.price), product_data: { name: i.name } },
    })),
    metadata: { orderId: insertedId.toString() },
    success_url: `${env.CLIENT_URL}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${env.CLIENT_URL}/payment/cancelled?order_id=${insertedId}`,
  });
  await orders.updateOne({ _id: insertedId }, { $set: { checkoutId: checkout.id } });
  res.status(201).json({ success: true, data: { url: checkout.url } });
});

orderRouter.post("/confirm", async (req, res) => {
  const { sessionId } = z.object({ sessionId: z.string().startsWith("cs_") }).parse(req.body);
  const checkout = await stripe.checkout.sessions.retrieve(sessionId);
  const mine = await orders.findOne({
    _id: toObjectId(checkout.metadata?.orderId), buyerId: toObjectId(req.user!.id),
  });
  if (!mine) throw new AppError(404, "Order not found");
  if (!(await fulfilOrder(checkout))) throw new AppError(402, "Payment is not completed");
  res.json({ success: true, data: { orderId: mine._id } });
});

orderRouter.get("/mine", async (req, res) => {
  const data = await orders
    .aggregate([
      { $match: { buyerId: toObjectId(req.user!.id) } },
      { $sort: { createdAt: -1 } },
      { $lookup: { from: "payments", localField: "_id", foreignField: "orderId", as: "payment" } },
      { $addFields: { payment: { $first: "$payment" } } },
    ])
    .toArray();
  res.json({ success: true, data });
});

orderRouter.post("/:id/cancel", async (req, res) => {
  const order = await orders.findOne({
    _id: toObjectId(req.params.id), buyerId: toObjectId(req.user!.id), status: "pending",
  });
  if (!order?.checkoutId) throw new AppError(404, "No pending order found");

  // Closing the Stripe page first means a cancelled order can never be paid
  let checkout = await stripe.checkout.sessions.retrieve(order.checkoutId);
  if (checkout.status === "open") checkout = await stripe.checkout.sessions.expire(order.checkoutId);
  if (checkout.status !== "expired") throw new AppError(409, "This order is already paid");
  await cancelOrder(checkout);
  res.json({ success: true, message: "Order cancelled" });
});

// Only a buyer with a paid order can download the file
orderRouter.get("/download/:productId", async (req, res) => {
  const productId = toObjectId(req.params.productId);
  const order = await orders.findOneAndUpdate(
    { buyerId: toObjectId(req.user!.id), paymentStatus: "paid", "items.productId": productId },
    { $set: { "items.$.downloadedAt": new Date() } },
  );
  if (!order) throw new AppError(403, "Buy this product to download it");

  const product = await products.findOne({ _id: productId });
  if (!product) throw new AppError(404, "Product not found");
  await sendFile(product.fileKey, res);
});