import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth.ts";
import { requireVerified } from "../../middleware/require-verified.ts";
import { createPostController } from "./posts.controller.ts";

export const postsRouter = Router();

postsRouter.post("/", requireAuth, requireVerified, createPostController);