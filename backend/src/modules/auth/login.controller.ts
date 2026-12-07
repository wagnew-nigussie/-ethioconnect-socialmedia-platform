import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { login } from "./login.service.ts";

const schema = z.object({
  identifier: z.string().min(1),
  password: z.string().min(1),
});

const reasons: Record<string, { status: number; message: string }> = {
  invalid: { status: 401, message: "Invalid credentials" },
  locked: { status: 423, message: "Account temporarily locked. Try again later." },
  unverified: { status: 403, message: "Please verify your email before logging in." },
  suspended: { status: 403, message: "Account suspended." },
  deactivated: { status: 403, message: "Account deactivated." },
  pending_deletion: { status: 403, message: "Account is scheduled for deletion." },
};

export async function loginController(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: { message: "Validation failed", status: 400 } });
    }

    const result = await login(parsed.data.identifier, parsed.data.password, {
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });

    if (!result.ok) {
      const r = reasons[result.reason];
      return res.status(r.status).json({ error: { message: r.message, status: r.status } });
    }

    res.cookie("refresh_token", result.refreshToken, {
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
      expires: result.refreshExpiresAt,
      path: "/api/auth",
    });

    return res.status(200).json({
      accessToken: result.accessToken,
      userId: result.userId,
      user: result.user,
      reactivated: result.reactivated ?? false,
    });
  } catch (err) {
    return next(err);
  }
}
