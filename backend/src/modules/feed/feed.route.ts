import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth.ts";
import { feedController } from "./feed.controller.ts";

export const feedRouter = Router();

feedRouter.get("/", requireAuth, feedController);