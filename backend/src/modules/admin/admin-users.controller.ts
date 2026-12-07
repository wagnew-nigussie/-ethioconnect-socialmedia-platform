import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { suspendUser, reinstateUser } from "./admin-users.service.ts";

const paramSchema = z.object({ id: z.string().min(1) });

const suspendBodySchema = z.object({
  duration: z.union([z.literal(1), z.literal(7), z.literal(30), z.literal("permanent")]),
  reason: z.string().trim().min(1, "Reason is required").max(500),
});

const reinstateBodySchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

export async function suspendUserController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = paramSchema.safeParse(req.params);
    if (!params.success) {
      return res.status(400).json({ error: { message: "Invalid user id", status: 400 } });
    }
    const body = suspendBodySchema.safeParse(req.body);
    if (!body.success) {
      return res.status(400).json({
        error: {
          message: "Validation failed",
          status: 400,
          details: z.flattenError(body.error),
        },
      });
    }
    const result = await suspendUser(params.data.id, req.user!.id, body.data, {
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });
    if (!result.ok) {
      if (result.reason === "not_found") {
        return res.status(404).json({ error: { message: "User not found", status: 404 } });
      }
      if (result.reason === "cannot_suspend_self") {
        return res.status(400).json({ error: { message: "You cannot suspend your own account", status: 400 } });
      }
      return res.status(400).json({ error: { message: "Reason is required", status: 400 } });
    }
    return res.status(200).json(result.user);
  } catch (err) {
    return next(err);
  }
}

export async function reinstateUserController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = paramSchema.safeParse(req.params);
    if (!params.success) {
      return res.status(400).json({ error: { message: "Invalid user id", status: 400 } });
    }
    const body = reinstateBodySchema.safeParse(req.body ?? {});
    if (!body.success) {
      return res.status(400).json({
        error: {
          message: "Validation failed",
          status: 400,
          details: z.flattenError(body.error),
        },
      });
    }
    const result = await reinstateUser(params.data.id, req.user!.id, body.data.reason, {
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });
    if (!result.ok) {
      return res.status(404).json({ error: { message: "User not found", status: 404 } });
    }
    return res.status(200).json(result.user);
  } catch (err) {
    return next(err);
  }
}
