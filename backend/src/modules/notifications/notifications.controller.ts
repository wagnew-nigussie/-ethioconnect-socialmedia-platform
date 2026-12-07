import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import {
  getNotificationPreferences,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  updateNotificationPreferences,
} from "./notifications.service.ts";

const prefsSchema = z.object({
  likes: z.boolean().optional(),
  comments: z.boolean().optional(),
  follows: z.boolean().optional(),
  mentions: z.boolean().optional(),
  messages: z.boolean().optional(),
  groups: z.boolean().optional(),
  emailNotifications: z.boolean().optional(),
});

export async function listNotificationsController(req: Request, res: Response, next: NextFunction) {
  try {
    const cursor = typeof req.query.cursor === "string" ? req.query.cursor : undefined;
    const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 20) || 20));
    const filter = typeof req.query.filter === "string" ? req.query.filter : undefined;
    const data = await listNotifications(req.user!.id, cursor, limit, filter);
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
}

export async function markReadController(req: Request, res: Response, next: NextFunction) {
  try {
    const updated = await markNotificationRead(req.user!.id, String(req.params.id ?? ""));
    if (!updated) return res.status(404).json({ error: { message: "Notification not found", status: 404 } });
    return res.status(200).json(updated);
  } catch (err) {
    return next(err);
  }
}

export async function markAllReadController(req: Request, res: Response, next: NextFunction) {
  try {
    const count = await markAllNotificationsRead(req.user!.id);
    return res.status(200).json({ updated: count });
  } catch (err) {
    return next(err);
  }
}

export async function getPreferencesController(req: Request, res: Response, next: NextFunction) {
  try {
    const prefs = await getNotificationPreferences(req.user!.id);
    return res.status(200).json(prefs);
  } catch (err) {
    return next(err);
  }
}

export async function updatePreferencesController(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = prefsSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: { message: "Validation failed", status: 400 } });
    }
    const prefs = await updateNotificationPreferences(req.user!.id, parsed.data);
    return res.status(200).json(prefs);
  } catch (err) {
    return next(err);
  }
}
