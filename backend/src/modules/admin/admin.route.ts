import { Router } from "express";
import { requireRole } from "../../middleware/require-role.ts";
import { pingController } from "./admin.controller.ts";

export const adminRouter = Router();

adminRouter.get(
  "/ping",
  requireRole("PLATFORM_ADMIN", "MODERATOR"),
  pingController,
);