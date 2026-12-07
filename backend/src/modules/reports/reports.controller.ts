import type { Request, Response, NextFunction } from "express";
import { createReportSchema, listReportsQuerySchema } from "./reports.schema.ts";
import { appealReport, createReport, listMyReports } from "./reports.service.ts";

export async function createReportController(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = createReportSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: { message: "Validation failed", status: 400, details: parsed.error.flatten() },
      });
    }
    const result = await createReport(req.user!.id, parsed.data);
    if (!result.ok) {
      if (result.reason === "target_not_found") {
        return res.status(404).json({ error: { message: "Target not found", status: 404 } });
      }
      return res.status(409).json({
        error: { message: "You have already submitted this report", status: 409 },
      });
    }
    return res.status(201).json({
      id: result.id,
      autoHidden: result.autoHidden,
      message: "Report submitted",
    });
  } catch (err) {
    return next(err);
  }
}

export async function listMyReportsController(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = listReportsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        error: { message: "Invalid query", status: 400, details: parsed.error.flatten() },
      });
    }
    const result = await listMyReports(req.user!.id, parsed.data.cursor, parsed.data.limit);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function appealReportController(req: Request, res: Response, next: NextFunction) {
  try {
    const reason = String(req.body?.reason ?? "").trim();
    if (!reason || reason.length > 500) {
      return res.status(400).json({ error: { message: "Appeal reason (1-500 chars) is required", status: 400 } });
    }
    const result = await appealReport(String(req.params.id ?? ""), req.user!.id, reason);
    if (!result.ok) {
      const status = result.reason === "not_found" ? 404 : result.reason === "forbidden" ? 403 : 409;
      return res.status(status).json({ error: { message: `Cannot appeal: ${result.reason}`, status } });
    }
    return res.status(200).json(result.report);
  } catch (err) {
    return next(err);
  }
}
