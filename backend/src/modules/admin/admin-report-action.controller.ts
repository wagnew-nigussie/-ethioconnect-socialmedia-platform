import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { actionReport, type ReportStatus } from "./admin-report-action.service.ts";

const paramSchema = z.object({ id: z.string().min(1) });

const bodySchema = z.object({
  status: z.enum(["reviewed", "actioned", "dismissed"]),
  notes: z.string().max(500).optional(),
});

export async function actionReportController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = paramSchema.safeParse(req.params);
    if (!params.success) {
      return res.status(400).json({ error: { message: "Invalid report id", status: 400 } });
    }
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: { message: "Validation failed", status: 400, details: parsed.error.flatten() },
      });
    }

    const result = await actionReport(
      params.data.id,
      req.user!.id,
      parsed.data.status as ReportStatus,
      parsed.data.notes,
      { ipAddress: req.ip, userAgent: req.headers["user-agent"] },
    );
    if (!result.ok) {
      return res.status(404).json({ error: { message: "Report not found", status: 404 } });
    }
    return res.status(200).json(result.report);
  } catch (err) {
    return next(err);
  }
}