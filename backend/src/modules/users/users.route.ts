import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth.ts";
import { getProfileController, updateMeController } from "./users.controller.ts";

export const usersRouter = Router();

usersRouter.get("/:username", getProfileController);
usersRouter.patch("/me", requireAuth, updateMeController);