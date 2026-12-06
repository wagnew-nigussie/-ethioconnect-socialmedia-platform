import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { resetPassword } from "./password-reset.service.ts";

const passwordSchema = z
  .string()
  .min(8)
  .max(128)
  .refine((v) => /[a-z]/.test(v), "Must contain lowercase")
  .refine((v) => /[A-Z]/.test(v), "Must contain uppercase")
  .refine((v) => /[0-9]/.test(v), "Must contain digit");

const schema = z.object({
  token: z.string().min(1),
  newPassword: passwordSchema,
});

export async function resetController(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: { message: "Validation failed", status: 400, details: parsed.error.flatten() },
      });
    }
    const result = await resetPassword(parsed.data.token, parsed.data.newPassword);
    if (result.ok) {
      res.clearCookie("refresh_token", { path: "/api/auth" });
      return res.status(200).json({ message: "Password reset. Please log in again." });
    }
    const map: Record<string, { status: number; message: string }> = {
      invalid: { status: 404, message: "Invalid reset link" },
      used: { status: 410, message: "Reset link already used" },
      expired: { status: 410, message: "Reset link expired" },
    };
    const r = map[result.reason];
    return res.status(r.status).json({ error: { message: r.message, status: r.status } });
  } catch (err) {
    return next(err);
  }
}