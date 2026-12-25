import { z } from "zod";

export const createReviewSchema = z.object({
  itemId: z.string().min(1, "Menu item ID is required"),
  rating: z.coerce
    .number()
    .int("Rating must be a whole number")
    .min(1, "Rating must be at least 1 star")
    .max(5, "Rating cannot exceed 5 stars"),
  comment: z
    .string()
    .trim()
    .min(3, "Review comment must be at least 3 characters")
    .max(1000, "Review comment cannot exceed 1000 characters"),
});

export type CreateReviewInput = z.infer<typeof createReviewSchema>;
