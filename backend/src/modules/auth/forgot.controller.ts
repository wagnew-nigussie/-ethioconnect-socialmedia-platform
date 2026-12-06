import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { requestPasswordReset } from "./password-reset.service.ts";

const schema = z.object({ email: z.string().email() });
const GENERIC = { message: "If the account exists, a reset link has been sent." };

export async function forgotController(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: { message: "Validation failed", status: 400 } });
    }
    await requestPasswordReset(parsed.data.email, {
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });
    return res.status(200).json(GENERIC);
  } catch (err) {
    return next(err);
  }
}