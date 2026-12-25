import { isValidObjectId } from "mongoose";
import { Notification, type NotificationType } from "../models/notification.model.js";
import { HttpError } from "../middlewares/error.middleware.js";

async function sendOptionalEmail(params: {
  to?: string | null;
  subject: string;
  html: string;
}) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || !params.to) return;

  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || "PizzaHub <notifications@pizzahub.app>",
        to: [params.to],
        subject: params.subject,
        html: params.html,
      }),
    });
  } catch (err) {
    console.warn("Optional email notification warning:", err);
  }
}

export async function createNotification(input: {
  userId: string;
  title: string;
  message: string;
  type: NotificationType;
  link: string;
  emailTo?: string | null;
}) {
  try {
    const doc = await Notification.create({
      userId: input.userId,
      title: input.title,
      message: input.message,
      type: input.type,
      link: input.link,
      isRead: false,
    });

    if (input.emailTo) {
      void sendOptionalEmail({
        to: input.emailTo,
        subject: `PizzaHub — ${input.title}`,
        html: `<div style="font-family:sans-serif;max-width:520px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
          <h2 style="color:#f43f5e;margin:0 0 12px;">${input.title}</h2>
          <p style="color:#374151;line-height:1.6;">${input.message}</p>
          <p style="margin-top:20px;font-size:12px;color:#6b7280;">PizzaHub Order Notification</p>
        </div>`,
      });
    }

    return doc;
  } catch (err) {
    console.warn("Failed to create notification:", err);
    return null;
  }
}

export async function getMyNotifications(userId: string) {
  const [notifications, unreadCount] = await Promise.all([
    Notification.find({ userId }).sort({ createdAt: -1 }).limit(20),
    Notification.countDocuments({ userId, isRead: false }),
  ]);
  return { notifications, unreadCount };
}

export async function markNotificationRead(id: string, userId: string) {
  if (!isValidObjectId(id)) {
    throw new HttpError(404, "Notification not found");
  }
  const doc = await Notification.findOneAndUpdate(
    { _id: id, userId },
    { isRead: true },
    { new: true }
  );
  if (!doc) {
    throw new HttpError(404, "Notification not found");
  }
  return doc;
}

export async function markAllNotificationsRead(userId: string) {
  await Notification.updateMany({ userId, isRead: false }, { isRead: true });
  return { markedAllRead: true };
}
