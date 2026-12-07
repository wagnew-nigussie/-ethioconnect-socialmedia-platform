import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { listAdminReports, type ReportFilter } from "./admin-reports.service.ts";

const querySchema = z.object({
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  status: z.enum(["pending", "reviewed", "actioned", "dismissed"]).optional(),
  targetType: z.enum(["post", "comment", "profile", "message", "media"]).optional(),
});

export async function listReportsController(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = querySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        error: { message: "Invalid query", status: 400, details: parsed.error.flatten() },
      });
    }
    const filter: ReportFilter = {};
    if (parsed.data.status) filter.status = parsed.data.status;
    if (parsed.data.targetType) filter.targetType = parsed.data.targetType;

    const result = await listAdminReports(filter, parsed.data.cursor, parsed.data.limit);
    return res.status(200).json({ items: result.items, nextCursor: result.nextCursor });
  } catch (err) {
    return next(err);
  }
}
