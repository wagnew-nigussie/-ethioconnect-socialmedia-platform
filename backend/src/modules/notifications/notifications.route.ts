import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth.ts";
import {
  getPreferencesController,
  listNotificationsController,
  markAllReadController,
  markReadController,
  updatePreferencesController,
} from "./notifications.controller.ts";

export const notificationsRouter = Router();

notificationsRouter.use(requireAuth);
notificationsRouter.get("/", listNotificationsController);
notificationsRouter.post("/read-all", markAllReadController);
notificationsRouter.get("/preferences", getPreferencesController);
notificationsRouter.patch("/preferences", updatePreferencesController);
notificationsRouter.patch("/:id/read", markReadController);
