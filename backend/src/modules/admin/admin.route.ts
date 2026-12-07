import { Router } from "express";
import { requireRole } from "../../middleware/require-role.ts";
import { listReportsController } from "./admin-reports.controller.ts";
import { pingController } from "./admin.controller.ts";
import { actionReportController } from "./admin-report-action.controller.ts";
import { hidePostController, unhidePostController } from "./admin-posts.controller.ts";
import { suspendUserController, reinstateUserController } from "./admin-users.controller.ts";
import { listAuditLogsController } from "./admin-audit.controller.ts";
import { adminExtraRouter } from "./admin-extra.route.ts";

export const adminRouter = Router();

adminRouter.get(
  "/reports",
  requireRole("PLATFORM_ADMIN", "MODERATOR"),
  listReportsController,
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
adminRouter.post(
  "/users/:id/suspend",
  requireRole("PLATFORM_ADMIN"),
  suspendUserController,
);
adminRouter.post(
  "/users/:id/reinstate",
  requireRole("PLATFORM_ADMIN"),
  reinstateUserController,
);
adminRouter.get(
  "/audit-logs",
  requireRole("PLATFORM_ADMIN"),
  listAuditLogsController,
);
adminRouter.get(
  "/ping",
  requireRole("PLATFORM_ADMIN", "MODERATOR"),
  pingController,
);

adminRouter.use(adminExtraRouter);
