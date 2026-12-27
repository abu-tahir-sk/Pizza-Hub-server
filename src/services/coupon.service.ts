import { isValidObjectId } from "mongoose";
import { Coupon, type CouponDoc } from "../models/coupon.model.js";
import { MenuItem } from "../models/menuItem.model.js";
import { HttpError } from "../middlewares/error.middleware.js";
import type { CreateCouponInput, ValidateCouponInput } from "../validators/coupon.validator.js";

export function calculateDiscount(coupon: Pick<CouponDoc, "discountType" | "discountValue" | "maxDiscountAmount">, subtotal: number) {
  let discount = 0;
  if (coupon.discountType === "percentage") {
    discount = (subtotal * coupon.discountValue) / 100;
    if (coupon.maxDiscountAmount != null && coupon.maxDiscountAmount > 0) {
      discount = Math.min(discount, coupon.maxDiscountAmount);
    }
  } else {
    discount = coupon.discountValue;
  }

  discount = Math.min(subtotal, Math.max(0, discount));
  discount = Math.round(discount * 100) / 100;
  const finalTotal = Math.max(0, Math.round((subtotal - discount) * 100) / 100);

  return { discountAmount: discount, finalTotal };
}

export async function validateCouponForSubtotal(params: {
  code: string;
  vendorId: string;
  subtotal: number;
}) {
  const normalizedCode = params.code.trim().toUpperCase();
  const coupon = await Coupon.findOne({ code: normalizedCode });
  if (!coupon) {
    throw new HttpError(404, "Invalid promo code");
  }
  if (!coupon.isActive) {
    throw new HttpError(400, "This promo code is currently inactive");
  }
  if (coupon.expiresAt.getTime() < Date.now()) {
    throw new HttpError(400, "This promo code has expired");
  }
  if (coupon.usedCount >= coupon.maxUses) {
    throw new HttpError(400, "This promo code has reached its maximum usage limit");
  }
  if (coupon.vendorId && String(coupon.vendorId) !== String(params.vendorId)) {
    throw new HttpError(400, "This promo code is not valid for this restaurant");
  }
  if (params.subtotal < (coupon.minOrderAmount || 0)) {
    throw new HttpError(
      400,
      `Minimum order of $${Number(coupon.minOrderAmount).toFixed(2)} required for this promo code`
    );
  }

  const { discountAmount, finalTotal } = calculateDiscount(coupon, params.subtotal);

  return {
    coupon,
    code: coupon.code,
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
    subtotal: Math.round(params.subtotal * 100) / 100,
    discountAmount,
    finalTotal,
  };
}

export async function validateCouponPreview(input: ValidateCouponInput) {
  if (!isValidObjectId(input.itemId)) {
    throw new HttpError(404, "Menu item not found");
  }

  const item = await MenuItem.findById(input.itemId);
  if (!item || item.status !== "approved") {
    throw new HttpError(404, "Menu item not found");
  }
  if (!item.vendorId) {
    throw new HttpError(400, "The restaurant for this menu item is no longer available");
  }

  const quantity = Math.max(1, input.quantity || 1);
  const subtotal = Math.round(item.price * quantity * 100) / 100;

  const result = await validateCouponForSubtotal({
    code: input.code,
    vendorId: String(item.vendorId),
    subtotal,
  });

  return {
    code: result.code,
    discountType: result.discountType,
    discountValue: result.discountValue,
    subtotal: result.subtotal,
    discountAmount: result.discountAmount,
    finalTotal: result.finalTotal,
  };
}

export async function createCoupon(
  actor: { _id: string; role?: string },
  body: CreateCouponInput
) {
  if (body.expiresAt.getTime() <= Date.now()) {
    throw new HttpError(400, "Expiry date must be in the future");
  }

  const normalizedCode = body.code.trim().toUpperCase();
  const existing = await Coupon.findOne({ code: normalizedCode }).select("_id");
  if (existing) {
    throw new HttpError(409, `Promo code "${normalizedCode}" already exists`);
  }

  const isAdmin = actor.role === "admin";

  const coupon = await Coupon.create({
    code: normalizedCode,
    discountType: body.discountType,
    discountValue: body.discountValue,
    minOrderAmount: body.minOrderAmount ?? 0,
    maxDiscountAmount: body.maxDiscountAmount ?? null,
    maxUses: body.maxUses,
    expiresAt: body.expiresAt,
    isActive: true,
    vendorId: isAdmin ? null : actor._id,
    createdBy: actor._id,
  });

  return coupon;
}

export async function listCoupons(actor: { _id: string; role?: string }) {
  const filter = actor.role === "admin" ? {} : { vendorId: actor._id };
  return Coupon.find(filter)
    .sort({ createdAt: -1 })
    .populate("vendorId", "name businessName")
    .populate("createdBy", "name role");
}

export async function toggleCoupon(id: string, actor: { _id: string; role?: string }) {
  if (!isValidObjectId(id)) {
    throw new HttpError(404, "Coupon not found");
  }

  const coupon =
    actor.role === "admin"
      ? await Coupon.findById(id)
      : await Coupon.findOne({ _id: id, vendorId: actor._id });

  if (!coupon) {
    throw new HttpError(404, "Coupon not found");
  }

  coupon.isActive = !coupon.isActive;
  await coupon.save();
  return coupon;
}

export async function deleteCoupon(id: string, actor: { _id: string; role?: string }) {
  if (!isValidObjectId(id)) {
    throw new HttpError(404, "Coupon not found");
  }

  const coupon =
    actor.role === "admin"
      ? await Coupon.findByIdAndDelete(id)
      : await Coupon.findOneAndDelete({ _id: id, vendorId: actor._id });

  if (!coupon) {
    throw new HttpError(404, "Coupon not found");
  }

  return coupon;
}
