import { Schema, model, Types } from "mongoose";

const reviewSchema = new Schema(
  {
    itemId: { type: Types.ObjectId, ref: "menuItem", required: true, index: true },
    vendorId: { type: Types.ObjectId, ref: "User", required: true, index: true },
    customerId: { type: Types.ObjectId, ref: "User", required: true, index: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, required: true, trim: true, minlength: 3, maxlength: 1000 },
    verifiedPurchase: { type: Boolean, default: true },
  },
  { timestamps: true }
);

// One verified review per customer per menu item
reviewSchema.index({ itemId: 1, customerId: 1 }, { unique: true });

export interface ReviewDoc {
  _id: Types.ObjectId;
  itemId: Types.ObjectId;
  vendorId: Types.ObjectId;
  customerId: Types.ObjectId;
  rating: number;
  comment: string;
  verifiedPurchase: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export const Review = model<ReviewDoc>("review", reviewSchema);
