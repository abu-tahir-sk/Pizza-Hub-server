import { Router } from "express";
import { verifyJWT, requireRole, type AuthedRequest } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import { asyncRoute } from "../utils/async-handler.js";
import { createReviewSchema } from "../validators/review.validator.js";
import * as reviewController from "../controllers/review.controller.js";

export const reviewRouter = Router();

/* Public */
reviewRouter.get("/item/:itemId", asyncRoute(reviewController.getItemReviews));

/* Authenticated Customer */
reviewRouter.get(
  "/item/:itemId/eligibility",
  verifyJWT,
  asyncRoute<AuthedRequest>(reviewController.getReviewEligibility)
);
reviewRouter.post(
  "/",
  verifyJWT,
  requireRole("customer", "admin", "vendor"),
  validate({ body: createReviewSchema }),
  asyncRoute<AuthedRequest>(reviewController.createReview)
);
reviewRouter.delete(
  "/:id",
  verifyJWT,
  asyncRoute<AuthedRequest>(reviewController.deleteReview)
);

/* Vendor */
reviewRouter.get(
  "/vendor",
  verifyJWT,
  requireRole("vendor", "admin"),
  asyncRoute<AuthedRequest>(reviewController.getVendorReviews)
);
