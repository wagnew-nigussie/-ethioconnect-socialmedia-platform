import type { Request, Response, NextFunction } from "express";
import { updateProfileSchema } from "./users.schema.ts";
import { getPublicProfile, updateOwnProfile } from "./users.service.ts";

export async function getProfileController(req: Request, res: Response, next: NextFunction) {
  try {
    const username = String(req.params.username ?? "");
    if (!username) {
      return res.status(400).json({ error: { message: "Missing username", status: 400 } });
    }
    const profile = await getPublicProfile(username, req.user?.id ?? null);
    if (!profile) {
      return res.status(404).json({ error: { message: "User not found", status: 404 } });
    }
    return res.status(200).json(profile);
  } catch (err) {
    return next(err);
  }
}

export async function updateMeController(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: { message: "Validation failed", status: 400, details: parsed.error.flatten() },
      });
    }
    const userId = req.user!.id;
    const updated = await updateOwnProfile(userId, parsed.data);
    if (!updated) {
      return res.status(404).json({ error: { message: "User not found", status: 404 } });
    }
    return res.status(200).json(updated);
  } catch (err) {
    return next(err);
  }
}
