import { MongoClient } from "mongodb";
import { env } from "./env.js";

export const client = new MongoClient(env.MONGODB_URI, {
  serverSelectionTimeoutMS: 5000,
});

export const db = client.db(env.DB_NAME);

export async function connectDB() {
  await client.connect();
  await db.command({ ping: 1 });
  console.log("MongoDB connected");
}