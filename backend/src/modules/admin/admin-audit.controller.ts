import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { listAuditLogs } from "./admin-audit.service.ts";

const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  action: z.string().trim().min(1).max(120).optional(),
  userId: z.string().trim().min(1).max(120).optional(),
});

export async function listAuditLogsController(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = querySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        error: {
          message: "Invalid query parameters",
          status: 400,
          details: z.flattenError(parsed.error),
        },
      });
    }
    const result = await listAuditLogs(parsed.data);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}
