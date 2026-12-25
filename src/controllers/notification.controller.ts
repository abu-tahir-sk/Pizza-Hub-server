import type { Response } from "express";
import type { AuthedRequest } from "../middlewares/auth.middleware.js";
import * as notificationService from "../services/notification.service.js";
import { sendSuccess } from "../utils/api-response.js";
import { routeParam } from "../utils/params.js";

export async function getMyNotifications(req: AuthedRequest, res: Response): Promise<void> {
  const result = await notificationService.getMyNotifications(req.user!._id);
  sendSuccess(res, result);
}

export async function markRead(req: AuthedRequest, res: Response): Promise<void> {
  const doc = await notificationService.markNotificationRead(
    routeParam(req.params.id),
    req.user!._id
  );
  sendSuccess(res, doc, { message: "Notification marked as read" });
}

export async function markAllRead(req: AuthedRequest, res: Response): Promise<void> {
  const result = await notificationService.markAllNotificationsRead(req.user!._id);
  sendSuccess(res, result, { message: "All notifications marked as read" });
}
