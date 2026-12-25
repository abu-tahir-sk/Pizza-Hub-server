import type { Request, Response } from "express";
import type { AuthedRequest } from "../middlewares/auth.middleware.js";
import * as reviewService from "../services/review.service.js";
import { sendSuccess } from "../utils/api-response.js";
import { routeParam } from "../utils/params.js";
import type { CreateReviewInput } from "../validators/review.validator.js";

export async function getItemReviews(req: Request, res: Response): Promise<void> {
  const result = await reviewService.getItemReviews(routeParam(req.params.itemId));
  sendSuccess(res, result);
}

export async function getReviewEligibility(req: AuthedRequest, res: Response): Promise<void> {
  const result = await reviewService.checkReviewEligibility(
    routeParam(req.params.itemId),
    req.user!._id
  );
  sendSuccess(res, result);
}

export async function createReview(req: AuthedRequest, res: Response): Promise<void> {
  const result = await reviewService.createReview(
    req.user!._id,
    req.body as CreateReviewInput
  );
  sendSuccess(res, result, { status: 201, message: "Verified review submitted" });
}

export async function deleteReview(req: AuthedRequest, res: Response): Promise<void> {
  const result = await reviewService.deleteReview(routeParam(req.params.id), req.user!);
  sendSuccess(res, result, { message: "Review deleted" });
}

export async function getVendorReviews(req: AuthedRequest, res: Response): Promise<void> {
  const result = await reviewService.getVendorReviews(req.user!._id);
  sendSuccess(res, result);
}
