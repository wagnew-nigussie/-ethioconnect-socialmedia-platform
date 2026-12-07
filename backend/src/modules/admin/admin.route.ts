import { Router } from "express";
import { requireRole } from "../../middleware/require-role.ts";
import { listReportsController } from "./admin-reports.controller.ts";
import { pingController } from "./admin.controller.ts";
import { actionReportController } from "./admin-report-action.controller.ts";
import { hidePostController, unhidePostController } from "./admin-posts.controller.ts";
export const adminRouter = Router();

adminRouter.get(
  "/reports",
  requireRole("PLATFORM_ADMIN", "MODERATOR"),
  listReportsController
);
adminRouter.patch(
  "/reports/:id",
  requireRole("PLATFORM_ADMIN", "MODERATOR"),
  actionReportController,
);
adminRouter.post(
  "/posts/:id/hide",
  requireRole("PLATFORM_ADMIN", "MODERATOR"),
  hidePostController,
);
adminRouter.post(
  "/posts/:id/unhide",
  requireRole("PLATFORM_ADMIN", "MODERATOR"),
  unhidePostController,
);
adminRouter.get(
  "/ping",
  requireRole("PLATFORM_ADMIN", "MODERATOR"),
  pingController,
);