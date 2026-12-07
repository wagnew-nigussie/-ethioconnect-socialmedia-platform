import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth.ts";
import { optionalAuth } from "../../middleware/optional-auth.ts";
import { getProfileController, updateMeController } from "./users.controller.ts";
import { avatarController } from "./avatar.controller.ts";
import { coverController } from "./cover.controller.ts";
import { uploadSingleImage } from "./uploads.middleware.ts";

export const usersRouter = Router();

usersRouter.get("/:username", optionalAuth, getProfileController);
usersRouter.patch("/me", requireAuth, updateMeController);
usersRouter.post("/me/avatar", requireAuth, uploadSingleImage, avatarController);
usersRouter.post("/me/cover", requireAuth, uploadSingleImage, coverController);
