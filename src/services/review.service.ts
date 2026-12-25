import { isValidObjectId, Types } from "mongoose";
import { Review } from "../models/review.model.js";
import { MenuItem } from "../models/menuItem.model.js";
import { Order } from "../models/order.model.js";
import { HttpError } from "../middlewares/error.middleware.js";
import type { CreateReviewInput } from "../validators/review.validator.js";

/** Recomputes and stores rating & ratingCount on MenuItem from persisted reviews. */
export async function recalculateMenuItemRating(itemId: string) {
  const objectId = new Types.ObjectId(itemId);
  const stats = await Review.aggregate([
    { $match: { itemId: objectId } },
    {
      $group: {
        _id: "$itemId",
        avgRating: { $avg: "$rating" },
        count: { $sum: 1 },
      },
    },
  ]);

  const avgRating = stats.length > 0 ? Math.round(stats[0].avgRating * 10) / 10 : 0;
  const ratingCount = stats.length > 0 ? stats[0].count : 0;

  await MenuItem.findByIdAndUpdate(objectId, {
    rating: avgRating,
    ratingCount,
  });

  return { rating: avgRating, ratingCount };
}

export async function getItemReviews(itemId: string) {
  if (!isValidObjectId(itemId)) {
    throw new HttpError(404, "Menu item not found");
  }

  const reviews = await Review.find({ itemId })
    .sort({ createdAt: -1 })
    .populate("customerId", "name image");

  const totalReviews = reviews.length;
  const averageRating =
    totalReviews > 0
      ? Math.round((reviews.reduce((sum, r) => sum + r.rating, 0) / totalReviews) * 10) / 10
      : 0;

  return { reviews, averageRating, totalReviews };
}

export async function checkReviewEligibility(itemId: string, customerId: string) {
  if (!isValidObjectId(itemId)) {
    throw new HttpError(404, "Menu item not found");
  }

  const [acceptedOrder, existingReview] = await Promise.all([
    Order.findOne({ itemId, customerId, status: "accepted" }).select("_id"),
    Review.findOne({ itemId, customerId }).select("_id"),
  ]);

  const hasAcceptedOrder = Boolean(acceptedOrder);
  const alreadyReviewed = Boolean(existingReview);

  return {
    canReview: hasAcceptedOrder && !alreadyReviewed,
    hasAcceptedOrder,
    alreadyReviewed,
  };
}

export async function createReview(customerId: string, body: CreateReviewInput) {
  if (!isValidObjectId(body.itemId)) {
    throw new HttpError(404, "Menu item not found");
  }

  const item = await MenuItem.findById(body.itemId);
  if (!item || item.status !== "approved") {
    throw new HttpError(404, "Menu item not found");
  }

  if (String(item.vendorId) === String(customerId)) {
    throw new HttpError(403, "Vendors cannot review their own menu items");
  }

  const acceptedOrder = await Order.findOne({
    itemId: item._id,
    customerId,
    status: "accepted",
  }).select("_id");

  if (!acceptedOrder) {
    throw new HttpError(
      403,
      "Only customers with an accepted order for this item can submit a verified review"
    );
  }

  const existing = await Review.findOne({ itemId: item._id, customerId }).select("_id");
  if (existing) {
    throw new HttpError(409, "You have already reviewed this menu item");
  }

  const review = await Review.create({
    itemId: item._id,
    vendorId: item.vendorId,
    customerId,
    rating: body.rating,
    comment: body.comment,
    verifiedPurchase: true,
  });

  const summary = await recalculateMenuItemRating(String(item._id));
  const populated = await review.populate("customerId", "name image");

  return {
    review: populated,
    averageRating: summary.rating,
    totalReviews: summary.ratingCount,
  };
}

export async function deleteReview(
  reviewId: string,
  actor: { _id: string; role?: string }
) {
  if (!isValidObjectId(reviewId)) {
    throw new HttpError(404, "Review not found");
  }

  const review = await Review.findById(reviewId);
  if (!review) {
    throw new HttpError(404, "Review not found");
  }

  const isOwner = String(review.customerId) === String(actor._id);
  const isAdmin = actor.role === "admin";
  if (!isOwner && !isAdmin) {
    throw new HttpError(403, "You are not allowed to delete this review");
  }

  const itemId = String(review.itemId);
  await review.deleteOne();
  const summary = await recalculateMenuItemRating(itemId);

  return { deletedId: reviewId, ...summary };
}

export async function getVendorReviews(vendorId: string) {
  const reviews = await Review.find({ vendorId })
    .sort({ createdAt: -1 })
    .populate("customerId", "name image email")
    .populate("itemId", "itemName images category price");

  const totalReviews = reviews.length;
  const averageRating =
    totalReviews > 0
      ? Math.round((reviews.reduce((sum, r) => sum + r.rating, 0) / totalReviews) * 10) / 10
      : 0;

  const distribution: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  for (const r of reviews) {
    const key = Math.min(5, Math.max(1, Math.round(r.rating)));
    distribution[key] = (distribution[key] || 0) + 1;
  }

  return {
    reviews,
    averageRating,
    totalReviews,
    distribution,
  };
}
