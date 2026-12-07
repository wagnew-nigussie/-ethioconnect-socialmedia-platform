import { Router } from "express";
import { registerController } from "./register.controller.ts";
import { verifyEmailController } from "./verify.controller.ts";
import { resendController } from "./resend.controller.ts";
import { loginController } from "./login.controller.ts";
import { refreshController } from "./refresh.controller.ts";
import { logoutController, logoutAllController } from "./logout.controller.ts";
import { forgotController } from "./forgot.controller.ts";
import { resetController } from "./reset.controller.ts";
import { changeController } from "./change.controller.ts";
import {
  acceptPoliciesController,
  createExportController,
  deactivateController,
  deleteAccountController,
  downloadExportController,
  getMeController,
  listExportsController,
  listSessionsController,
  revokeSessionController,
} from "./account.controller.ts";
import { requireAuth } from "../../middleware/require-auth.ts";
import { authLimiter, passwordLimiter, registerLimiter } from "../../shared/rate-limit.ts";

export const authRouter = Router();

authRouter.post("/register", registerLimiter, registerController);
authRouter.get("/verify-email", verifyEmailController);
authRouter.post("/resend-verification", resendController);
authRouter.post("/login", authLimiter, loginController);
authRouter.post("/refresh", refreshController);
authRouter.post("/logout", logoutController);
authRouter.post("/logout-all", logoutAllController);
authRouter.post("/forgot-password", passwordLimiter, forgotController);
authRouter.post("/reset-password", passwordLimiter, resetController);
authRouter.post("/change-password", changeController);

authRouter.get("/me", requireAuth, getMeController);
authRouter.get("/sessions", requireAuth, listSessionsController);
authRouter.delete("/sessions/:id", requireAuth, revokeSessionController);
authRouter.post("/deactivate", requireAuth, deactivateController);
authRouter.post("/delete-account", requireAuth, deleteAccountController);
authRouter.post("/data-export", requireAuth, createExportController);
authRouter.get("/data-export", requireAuth, listExportsController);
authRouter.get("/data-export/:id", requireAuth, downloadExportController);
authRouter.post("/accept-policies", requireAuth, acceptPoliciesController);
