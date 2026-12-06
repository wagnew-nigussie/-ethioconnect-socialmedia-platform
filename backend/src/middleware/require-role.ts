import type { Request, Response, NextFunction } from "express";
import { requireAuth } from "./require-auth.ts";

export function requireRole(...allowed: string[]) {
  return [
    requireAuth,
    (req: Request, res: Response, next: NextFunction) => {
      if (!req.user) {
        return res.status(401).json({ error: { message: "Not authenticated", status: 401 } });
      }
      if (!allowed.includes(req.user.role)) {
        return res.status(403).json({ error: { message: "Forbidden", status: 403 } });
      }
      return next();
    },
  ];
}