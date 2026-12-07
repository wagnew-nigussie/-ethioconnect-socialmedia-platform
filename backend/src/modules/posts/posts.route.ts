import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth.ts";
import { requireVerified } from "../../middleware/require-verified.ts";
import {
  createPostController,
  editPostController,
  deletePostController,
} from "./posts.controller.ts";
import { likeController, unlikeController } from "./like.controller.ts";
import { uploadPostImage } from "./post-upload.middleware.ts";
import { attachMediaController, deleteMediaController } from "./post-media.controller.ts";

export const postsRouter = Router();

postsRouter.post("/", requireAuth, requireVerified, createPostController);
postsRouter.patch("/:id", requireAuth, requireVerified, editPostController);
postsRouter.delete("/:id", requireAuth, requireVerified, deletePostController);
postsRouter.post("/:id/like", requireAuth, likeController);
postsRouter.delete("/:id/like", requireAuth, unlikeController);
postsRouter.post("/:id/media", requireAuth, requireVerified, uploadPostImage, attachMediaController);
postsRouter.delete("/:id/media/:mediaId", requireAuth, requireVerified, deleteMediaController);