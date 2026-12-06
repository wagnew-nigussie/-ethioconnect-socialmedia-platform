import type { Request, Response, NextFunction } from "express";
import { requireAuth } from "../../middleware/require-auth.ts";
import { logoutCurrent, logoutAll } from "./logout.service.ts";

export async function logoutController(req: Request, res: Response, next: NextFunction) {
  try {
    const raw = req.cookies?.refresh_token ?? "";
    await logoutCurrent(raw, { ipAddress: req.ip, userAgent: req.headers["user-agent"] });
    res.clearCookie("refresh_token", { path: "/api/auth" });
    return res.status(200).json({ message: "Logged out" });
  } catch (err) {
    return next(err);
  }
}

export const logoutAllController = [
  requireAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const result = await logoutAll(userId, { ipAddress: req.ip, userAgent: req.headers["user-agent"] });
      res.clearCookie("refresh_token", { path: "/api/auth" });
      return res.status(200).json({ message: "Logged out from all devices", count: result.count });
    } catch (err) {
      return next(err);
    }
  },
];