import type { Request, Response, NextFunction } from "express";
import { prisma } from "../db/prisma.ts";

export async function requireVerified(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({ error: { message: "Not authenticated", status: 401 } });
  }
  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: { emailVerifiedAt: true, status: true },
  });
  if (!user || !user.emailVerifiedAt || user.status !== "ACTIVE") {
    return res.status(403).json({
      error: { message: "Email verification required to perform this action", status: 403 },
    });
  }
  return next();
}