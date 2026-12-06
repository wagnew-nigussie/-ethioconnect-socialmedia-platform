import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth.ts";
import { requireVerified } from "../../middleware/require-verified.ts";
import {
  createCommentController,
  listCommentsController,
  deleteCommentController,
} from "./comments.controller.ts";

export const commentsRouter = Router();

commentsRouter.post("/posts/:id/comments", requireAuth, requireVerified, createCommentController);
commentsRouter.get("/posts/:id/comments", listCommentsController);
commentsRouter.delete("/comments/:id", requireAuth, requireVerified, deleteCommentController);