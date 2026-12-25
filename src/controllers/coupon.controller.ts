import type { Response } from "express";
import type { AuthedRequest } from "../middlewares/auth.middleware.js";
import * as couponService from "../services/coupon.service.js";
import { sendSuccess } from "../utils/api-response.js";
import { routeParam } from "../utils/params.js";
import type { CreateCouponInput, ValidateCouponInput } from "../validators/coupon.validator.js";

export async function validateCoupon(req: AuthedRequest, res: Response): Promise<void> {
  const result = await couponService.validateCouponPreview(req.body as ValidateCouponInput);
  sendSuccess(res, result, { message: "Promo code applied" });
}

export async function createCoupon(req: AuthedRequest, res: Response): Promise<void> {
  const coupon = await couponService.createCoupon(req.user!, req.body as CreateCouponInput);
  sendSuccess(res, coupon, { status: 201, message: "Promo coupon created" });
}

export async function listCoupons(req: AuthedRequest, res: Response): Promise<void> {
  const coupons = await couponService.listCoupons(req.user!);
  sendSuccess(res, coupons);
}

export async function toggleCoupon(req: AuthedRequest, res: Response): Promise<void> {
  const coupon = await couponService.toggleCoupon(routeParam(req.params.id), req.user!);
  sendSuccess(res, coupon, {
    message: coupon.isActive ? "Promo coupon activated" : "Promo coupon paused",
  });
}

export async function deleteCoupon(req: AuthedRequest, res: Response): Promise<void> {
  await couponService.deleteCoupon(routeParam(req.params.id), req.user!);
  sendSuccess(res, { deleted: true }, { message: "Promo coupon deleted" });
}
