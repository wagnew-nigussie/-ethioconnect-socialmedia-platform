import type { Request, Response, NextFunction } from "express";
import { verifyEmail } from "./verify.service.ts";

export async function verifyEmailController(req: Request, res: Response, next: NextFunction) {
  try {
    const token = typeof req.query.token === "string" ? req.query.token : "";
    if (!token) {
      return res.status(400).json({ error: { message: "Missing token", status: 400 } });
    }

    const result = await verifyEmail(token);
    if (result.ok) {
      return res.status(200).json({ message: "Email verified. You can now log in." });
    }

    const status = result.reason === "invalid" ? 404 : 410;
    const message =
      result.reason === "expired" ? "Verification link expired" :
      result.reason === "used"    ? "Verification link already used" :
                                    "Invalid verification link";
    return res.status(status).json({ error: { message, status } });
  } catch (err) {
    return next(err);
  }
}