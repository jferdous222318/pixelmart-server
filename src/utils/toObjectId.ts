import { ObjectId } from "mongodb";
import { AppError } from "./AppError.js";

export function toObjectId(id: unknown) {
  if (typeof id !== "string" || !/^[a-f\d]{24}$/i.test(id)) {
    throw new AppError(400, "Invalid id");
  }
  return new ObjectId(id);
}