import { Router } from "express";
import { AppError } from "../../utils/AppError.js";
import { toObjectId } from "../../utils/toObjectId.js";
import { findApprovedProducts, products, publicStages,getActiveSellerIds } from "./product.service.js";
import { listSchema } from "./product.validation.js";

export const productRouter = Router();

productRouter.get("/", async (req, res) => {
  // Empty values such as ?category= are ignored
  const query = Object.fromEntries(Object.entries(req.query).filter(([, v]) => v !== ""));
  res.json({ success: true, ...(await findApprovedProducts(listSchema.parse(query))) });
});

productRouter.get("/:id", async (req, res) => {
  const [data] = await products
    .aggregate([
            {
        $match: {
          _id: toObjectId(req.params.id),
          status: "approved",
          sellerId: { $in: await getActiveSellerIds() },
        },
      },
      ...publicStages,
    ])
    .toArray();
  if (!data) throw new AppError(404, "Product not found");
  res.json({ success: true, data });
});