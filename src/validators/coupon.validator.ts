import { z } from "zod";

export const createCouponSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .min(3, "Promo code must be at least 3 characters")
      .max(32, "Promo code cannot exceed 32 characters")
      .regex(/^[A-Z0-9_-]+$/, "Code can only contain letters, numbers, hyphens, and underscores"),
    discountType: z.enum(["percentage", "fixed"]),
    discountValue: z.coerce.number().positive("Discount value must be greater than 0"),
    minOrderAmount: z.coerce.number().min(0).optional().default(0),
    maxDiscountAmount: z.coerce.number().min(0).nullable().optional().default(null),
    maxUses: z.coerce.number().int().min(1, "Max uses must be at least 1").max(100000),
    expiresAt: z.coerce.date(),
  })
  .refine(
    (data) => data.discountType !== "percentage" || data.discountValue <= 90,
    {
      message: "Percentage discount cannot exceed 90%",
      path: ["discountValue"],
    }
  );

export const validateCouponSchema = z.object({
  code: z.string().trim().min(1, "Please enter a promo code").max(32),
  itemId: z.string().min(1, "Menu item ID is required"),
  quantity: z.coerce.number().int().min(1).max(20).optional().default(1),
});

export type CreateCouponInput = z.infer<typeof createCouponSchema>;
export type ValidateCouponInput = z.infer<typeof validateCouponSchema>;
