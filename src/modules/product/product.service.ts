import type { Document, Filter, Sort } from "mongodb";
import type { z } from "zod";
import { db } from "../../config/db.js";
import { toObjectId } from "../../utils/toObjectId.js";
import type { listSchema } from "./product.validation.js";

export const products = db.collection("products");

// Adds seller and category names, and hides private fields
export const publicStages: Document[] = [
  { $lookup: { from: "user", localField: "sellerId", foreignField: "_id", as: "seller" } },
  { $lookup: { from: "categories", localField: "categoryId", foreignField: "_id", as: "category" } },
  { $unwind: "$seller" },
  { $unwind: "$category" },
  {
    $addFields: {
      seller: { _id: "$seller._id", name: "$seller.name", image: "$seller.image" },
      category: { _id: "$category._id", name: "$category.name" },
    },
  },
  { $project: { fileKey: 0, rejectionReason: 0, sellerId: 0, categoryId: 0 } },
];

// Products of blocked or removed sellers are hidden from the public
export const getActiveSellerIds = () =>
  db.collection("user").distinct("_id", { role: "seller", status: "active" });
const sorts: Record<string, Sort> = {
  recent: { createdAt: -1, _id: -1 },
    rating: { ratingAverage: -1, ratingCount: -1, _id: -1 },
  popular: { totalSales: -1, _id: -1 },
  price_asc: { finalPrice: 1, _id: 1 },
  price_desc: { finalPrice: -1, _id: -1 },
};

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export async function findApprovedProducts(query: z.infer<typeof listSchema>) {
    const { search, category, seller, minPrice, maxPrice, rating, fileType, sort, page, limit } = query;
  const activeSellers = await getActiveSellerIds();
  const filter: Filter<Document> = { status: "approved", sellerId: { $in: activeSellers } };

  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");
    // Creator and category names live in other collections
    const [creators, categoryIds] = await Promise.all([
      db.collection("user").distinct("_id", { _id: { $in: activeSellers }, name: regex }),
      db.collection("categories").distinct("_id", { name: regex }),
    ]);
    filter.$or = [
      { name: regex }, { description: regex }, { tags: regex }, { fileType: regex },
      { sellerId: { $in: creators } }, { categoryId: { $in: categoryIds } },
    ];
  }
  if (seller) filter.$and = [{ sellerId: toObjectId(seller) }];
  if (category) filter.categoryId = toObjectId(category);
  if (fileType) filter.fileType = fileType;
  if (rating !== undefined) filter.ratingAverage = { $gte: rating };
  if (minPrice !== undefined || maxPrice !== undefined) {
    filter.finalPrice = {
      ...(minPrice !== undefined && { $gte: minPrice }),
      ...(maxPrice !== undefined && { $lte: maxPrice }),
    };
  }

  const [data, total] = await Promise.all([
    products
      .aggregate([
        { $match: filter },
        { $sort: sorts[sort] as Document },
        { $skip: (page - 1) * limit },
        { $limit: limit },
        ...publicStages,
      ])
      .toArray(),
    products.countDocuments(filter),
  ]);

  return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
}