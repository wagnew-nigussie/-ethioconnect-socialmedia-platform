import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import "dotenv/config";
import { prisma } from "../../db/prisma.ts";
import { issueVerificationToken, canResend } from "./verify.service.ts";

const schema = z.object({ email: z.string().email() });

export async function resendController(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: { message: "Validation failed", status: 400 } });
    }

    const user = await prisma.user.findUnique({
      where: { email: parsed.data.email },
      select: { id: true, email: true, fullName: true, status: true },
    });

    const genericResponse = { message: "If the account exists and is unverified, a new link has been sent." };
    if (!user || user.status !== "PENDING_VERIFICATION") {
      return res.status(200).json(genericResponse);
    }

    const allowed = await canResend(user.id);
    if (!allowed) {
      return res.status(429).json({ error: { message: "Too many requests. Try again later.", status: 429 } });
    }

    await issueVerificationToken(user.id, user.email, user.fullName);
    return res.status(200).json(genericResponse);
  } catch (err) {
    return next(err);
  }
}
