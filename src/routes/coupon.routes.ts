import { Router } from "express";
import { verifyJWT, requireRole, type AuthedRequest } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import { asyncRoute } from "../utils/async-handler.js";
import { createCouponSchema, validateCouponSchema } from "../validators/coupon.validator.js";
import * as couponController from "../controllers/coupon.controller.js";

export const couponRouter = Router();

/* Customer: validate promo code before placing order */
couponRouter.post(
  "/validate",
  verifyJWT,
  validate({ body: validateCouponSchema }),
  asyncRoute<AuthedRequest>(couponController.validateCoupon)
);

/* Vendor & Admin: manage promo coupons */
couponRouter.get(
  "/",
  verifyJWT,
  requireRole("vendor", "admin"),
  asyncRoute<AuthedRequest>(couponController.listCoupons)
);
couponRouter.post(
  "/",
  verifyJWT,
  requireRole("vendor", "admin"),
  validate({ body: createCouponSchema }),
  asyncRoute<AuthedRequest>(couponController.createCoupon)
);
couponRouter.patch(
  "/:id/toggle",
  verifyJWT,
  requireRole("vendor", "admin"),
  asyncRoute<AuthedRequest>(couponController.toggleCoupon)
);
couponRouter.delete(
  "/:id",
  verifyJWT,
  requireRole("vendor", "admin"),
  asyncRoute<AuthedRequest>(couponController.deleteCoupon)
);
