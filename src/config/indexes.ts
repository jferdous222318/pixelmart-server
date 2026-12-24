import { db } from "./db.js";

export async function createIndexes() {
  const products = db.collection("products");
  await Promise.all([
    db.collection("categories").createIndex({ slug: 1 }, { unique: true }),
    products.createIndex({ status: 1, createdAt: -1 }),
    products.createIndex({ status: 1, totalSales: -1 }),
    products.createIndex({ status: 1, finalPrice: 1 }),
    products.createIndex({ status: 1, categoryId: 1 }),
    products.createIndex({ sellerId: 1, createdAt: -1 }),
    db.collection("reviews").createIndex({ productId: 1, buyerId: 1 }, { unique: true }),
  ]);
}