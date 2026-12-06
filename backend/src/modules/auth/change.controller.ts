import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { requireAuth } from "../../middleware/require-auth.ts";
import { changePassword } from "./password-reset.service.ts";

const passwordSchema = z
  .string()
  .min(8)
  .max(128)
  .refine((v) => /[a-z]/.test(v), "Must contain lowercase")
  .refine((v) => /[A-Z]/.test(v), "Must contain uppercase")
  .refine((v) => /[0-9]/.test(v), "Must contain digit");

const schema = z.object({
  currentPassword: z.string().min(1),
  newPassword: passwordSchema,
});

const handler = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: { message: "Validation failed", status: 400, details: parsed.error.flatten() },
      });
    }
    const userId = req.user!.id;
    const result = await changePassword(
      userId,
      parsed.data.currentPassword,
      parsed.data.newPassword,
      { ipAddress: req.ip, userAgent: req.headers["user-agent"] },
    );
    if (result.ok) {
      res.clearCookie("refresh_token", { path: "/api/auth" });
      return res.status(200).json({ message: "Password changed. Please log in again." });
    }
    return res.status(401).json({ error: { message: "Current password is incorrect", status: 401 } });
  } catch (err) {
    return next(err);
  }
};

export const changeController = [requireAuth, handler];