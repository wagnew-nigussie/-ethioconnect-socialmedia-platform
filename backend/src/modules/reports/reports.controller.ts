import type { Request, Response, NextFunction } from "express";
import { createReportSchema, listReportsQuerySchema } from "./reports.schema.ts";
import { createReport, listMyReports } from "./reports.service.ts";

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
      return res.status(409).json({ error: { message: "You have already reported this for the same reason", status: 409 } });
    }
    return res.status(201).json({ id: result.id, message: "Report submitted" });
  } catch (err) {
    return next(err);
  }
}

export async function listMyReportsController(req: Request, res: Response, next: NextFunction) {
  try {
    const query = listReportsQuerySchema.safeParse(req.query);
    if (!query.success) {
      return res.status(400).json({
        error: { message: "Invalid query", status: 400, details: query.error.flatten() },
      });
    }
    const result = await listMyReports(req.user!.id, query.data.cursor, query.data.limit);
    return res.status(200).json({ items: result.items, nextCursor: result.nextCursor });
  } catch (err) {
    return next(err);
  }
}