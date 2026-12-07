import type { Request, Response, NextFunction } from "express";
import { verifyAccessToken } from "../modules/auth/tokens.ts";
import { prisma } from "../db/prisma.ts";

declare global {
  namespace Express {
    interface Request {
      user?: { id: string; role: string };
    }
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) {
    return res.status(401).json({ error: { message: "Missing access token", status: 401 } });
  }
  try {
    const payload = await verifyAccessToken(token);
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, role: true, status: true },
    });
    if (!user || user.status !== "ACTIVE") {
      return res.status(401).json({ error: { message: "Account is not active", status: 401 } });
    }
    req.user = { id: user.id, role: user.role };
    return next();
  } catch {
    return res.status(401).json({ error: { message: "Invalid or expired access token", status: 401 } });
  }
}
