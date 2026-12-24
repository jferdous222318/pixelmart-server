import { client, db } from "../config/db.js";

// Usage: npm run make-admin -- someone@example.com
const email = process.argv[2]?.toLowerCase();

if (!email) {
  console.log("Please provide an email address");
} else {
  const result = await db
    .collection("user")
    .updateOne({ email }, { $set: { role: "admin", updatedAt: new Date() } });
  console.log(result.matchedCount ? `${email} is now an admin` : "User not found");
}

await client.close();