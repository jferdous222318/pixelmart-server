import { client, db } from "../config/db.js";

// Usage: npm run seed-categories (safe to run more than once)
const names = [
  "Website Templates", "UI Kits", "Source Code", "Graphics",
  "Illustrations", "E-books", "Presentation Templates",
];

for (const name of names) {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  await db.collection("categories").updateOne(
    { slug },
    { $setOnInsert: { name, slug, isActive: true, createdAt: new Date() } },
    { upsert: true },
  );
}
console.log(`${names.length} categories are ready`);

await client.close();