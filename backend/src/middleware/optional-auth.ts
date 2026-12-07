import type { Request, Response, NextFunction } from "express";
import { verifyAccessToken } from "../modules/auth/tokens.ts";
import { prisma } from "../db/prisma.ts";

export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return next();
  try {
    const payload = await verifyAccessToken(token);
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, role: true, status: true },
    });
    if (user && user.status === "ACTIVE") {
      req.user = { id: user.id, role: user.role };
    }
  } catch {
    // ignore invalid token for optional routes
  }
  return next();
}
