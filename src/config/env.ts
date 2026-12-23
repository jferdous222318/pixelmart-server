import "dotenv/config";
import { z } from "zod";

// Check all environment variables once, so a missing one fails early
const schema = z.object({
  PORT: z.coerce.number().default(5000),
  NODE_ENV: z.enum(["development", "production"]).default("development"),
  MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
  DB_NAME: z.string().default("pixelmart"),
  CLIENT_URL: z.url().default("http://localhost:3000"),
});

export const env = schema.parse(process.env);