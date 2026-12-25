import { MongoClient } from "mongodb";
import { env } from "./env.js";

export const client = new MongoClient(env.MONGODB_URI, {
  serverSelectionTimeoutMS: 10000,
});
client.on("open", () => console.log("MongoDB connected"));

export const db = client.db(env.DB_NAME);

// Does nothing when already connected. Vercel can pause the server in the middle of
// connecting, so a failed attempt is tried once more.
export async function connectDB() {
  try {
    await client.connect();
  } catch {
    await client.connect();
  }
}