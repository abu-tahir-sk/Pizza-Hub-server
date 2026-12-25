import { Router } from "express";
import { verifyJWT, type AuthedRequest } from "../middlewares/auth.middleware.js";
import { asyncRoute } from "../utils/async-handler.js";
import * as notificationController from "../controllers/notification.controller.js";

export const notificationRouter = Router();

notificationRouter.get("/", verifyJWT, asyncRoute<AuthedRequest>(notificationController.getMyNotifications));
notificationRouter.patch("/read-all", verifyJWT, asyncRoute<AuthedRequest>(notificationController.markAllRead));
notificationRouter.patch("/:id/read", verifyJWT, asyncRoute<AuthedRequest>(notificationController.markRead));
