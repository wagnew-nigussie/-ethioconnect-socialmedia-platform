import type { Request, Response, NextFunction } from "express";
import { refresh } from "./refresh.service.ts";

const reasons: Record<string, { status: number; message: string }> = {
  missing: { status: 401, message: "Missing refresh token" },
  invalid: { status: 401, message: "Invalid refresh token" },
  expired: { status: 401, message: "Refresh token expired" },
  revoked: { status: 401, message: "Refresh token revoked" },
  reuse: { status: 401, message: "Session reuse detected. Please log in again." },
};

export async function refreshController(req: Request, res: Response, next: NextFunction) {
  try {
    const raw = req.cookies?.refresh_token ?? "";
    const result = await refresh(raw, {
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });

    if (!result.ok) {
      res.clearCookie("refresh_token", { path: "/api/auth" });
      const r = reasons[result.reason];
      return res.status(r.status).json({ error: { message: r.message, status: r.status } });
    }

    res.cookie("refresh_token", result.newRefreshToken, {
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
      expires: result.newRefreshExpiresAt,
      path: "/api/auth",
    });

    return res.status(200).json({ accessToken: result.accessToken, user: result.user });
  } catch (err) {
    return next(err);
  }
}
