import type { Request, Response, NextFunction } from "express";
import { registerSchema } from "../../validation/auth.schema.ts";
import { registerUser, ConflictError } from "./register.service.ts";

export async function registerController(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: { message: "Validation failed", status: 400, details: parsed.error.flatten() },
      });
    }

    const user = await registerUser(parsed.data);
    return res.status(201).json(user);
  } catch (err) {
    if (err instanceof ConflictError) {
      return res.status(409).json({ error: { message: err.message, status: 409 } });
    }
    return next(err);
  }
}