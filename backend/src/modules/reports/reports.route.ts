import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth.ts";
import {
  appealReportController,
  createReportController,
  listMyReportsController,
} from "./reports.controller.ts";

export const reportsRouter = Router();

reportsRouter.post("/", requireAuth, createReportController);
reportsRouter.get("/me", requireAuth, listMyReportsController);
reportsRouter.post("/:id/appeal", requireAuth, appealReportController);
