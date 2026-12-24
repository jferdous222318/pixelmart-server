import { z } from "zod";

export const fileTypes = ["ZIP", "PDF", "PSD", "FIG", "SVG", "PNG", "PPTX"] as const;
const MAX_FILE_SIZE = 100 * 1024 * 1024; // 100 MB
const imageUrl = z.url({ protocol: /^https?$/ });

// Fields a seller may send. Anything else (status, sales, rating) is removed.
export const productSchema = z.object({
  name: z.string().trim().min(3).max(100),
  categoryId: z.string(),
  shortDescription: z.string().trim().min(10).max(200),
  description: z.string().trim().min(30).max(5000),
  thumbnail: imageUrl,
  previewImages: z.array(imageUrl).min(1).max(6),
  fileKey: z.string().min(1),
  fileType: z.enum(fileTypes),
  fileSize: z.number().int().positive().max(MAX_FILE_SIZE),
  price: z.number().positive(),
  discountPrice: z.number().positive().nullable().default(null),
  tags: z.array(z.string().trim().toLowerCase().min(1)).min(1).max(10),
});

const optionalNumber = z.coerce.number().min(0).optional();

export const listSchema = z.object({
  search: z.string().trim().max(100).optional(),
  category: z.string().optional(),
  minPrice: optionalNumber,
  maxPrice: optionalNumber,
  rating: z.coerce.number().min(0).max(5).optional(),
  fileType: z.enum(fileTypes).optional(),
  sort: z.enum(["recent", "popular", "price_asc", "price_desc"]).default("recent"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(48).default(12),
});