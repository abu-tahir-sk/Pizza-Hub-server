import { Schema, model, Types } from "mongoose";

export const NOTIFICATION_TYPES = [
  "order_placed",
  "order_accepted",
  "order_rejected",
  "order_cancelled",
  "system",
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

const notificationSchema = new Schema(
  {
    userId: { type: Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    message: { type: String, required: true, trim: true, maxlength: 500 },
    type: { type: String, enum: NOTIFICATION_TYPES, default: "system" },
    link: { type: String, default: "/dashboard" },
    isRead: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

export interface NotificationDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  title: string;
  message: string;
  type: NotificationType;
  link: string;
  isRead: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export const Notification = model<NotificationDoc>("notification", notificationSchema);
