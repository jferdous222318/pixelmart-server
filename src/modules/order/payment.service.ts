import type { RequestHandler } from "express";
import Stripe from "stripe";
import { client, db } from "../../config/db.js";
import { env } from "../../config/env.js";
import { toObjectId } from "../../utils/toObjectId.js";

export const stripe = new Stripe(env.STRIPE_SECRET_KEY);

// Safe to call twice (webhook and success page)
export async function fulfilOrder(checkout: Stripe.Checkout.Session) {
  const orderId = checkout.metadata?.orderId;
  if (checkout.payment_status !== "paid" || !orderId) return false;
  const _id = toObjectId(orderId);
  const orders = db.collection("orders");

  await client.withSession((session) =>
    session.withTransaction(async () => {
      const order = await orders.findOneAndUpdate(
        { _id, paymentStatus: { $ne: "paid" }, total: (checkout.amount_total ?? 0) / 100 },
        { $set: { paymentStatus: "paid", status: "completed", paidAt: new Date() } },
        { session, returnDocument: "after" },
      );
      if (!order) return;
      await db.collection("payments").insertOne(
        {
          orderId: _id,
          buyerId: order.buyerId,
          transactionId: checkout.id,
          gateway: "stripe",
          amount: order.total,
          status: "paid",
          validatedAt: new Date(),
        },
        { session },
      );
      await db.collection("products").updateMany(
        { _id: { $in: order.items.map((i: { productId: unknown }) => i.productId) } },
        { $inc: { totalSales: 1 } },
        { session },
      );
    }),
  );
  return Boolean(await orders.findOne({ _id, paymentStatus: "paid" }));
}
// Keeps a record of checkouts that were never paid
export async function cancelOrder(checkout: Stripe.Checkout.Session) {
  const orderId = checkout.metadata?.orderId;
  if (!orderId) return;
  const order = await db.collection("orders").findOneAndUpdate(
    { _id: toObjectId(orderId), status: "pending" },
    { $set: { status: "cancelled", paymentStatus: "cancelled" } },
  );
  if (!order) return;
  await db.collection("payments").insertOne({
    orderId: order._id,
    buyerId: order.buyerId,
    transactionId: checkout.id,
    gateway: "stripe",
    amount: order.total,
    status: "cancelled",
    validatedAt: new Date(),
  });
}

export const stripeWebhook: RequestHandler = async (req, res) => {
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      req.body, req.headers["stripe-signature"] as string, env.STRIPE_WEBHOOK_SECRET ?? "",
    );
  } catch {
    res.status(400).json({ success: false, message: "Invalid signature" });
    return;
  }
  if (event.type === "checkout.session.completed")
    await fulfilOrder(event.data.object);
  if (event.type === "checkout.session.expired") await cancelOrder(event.data.object);
  res.json({ received: true });
};