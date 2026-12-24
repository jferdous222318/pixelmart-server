import app from "./app.js";
import { connectDB } from "./config/db.js";
import { env } from "./config/env.js";
import { createIndexes } from "./config/indexes.js";

async function start() {
  await connectDB();
  await createIndexes();
  app.listen(env.PORT, () => {
    console.log(`Server running on http://localhost:${env.PORT}`);
  });
}

start().catch((error) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});