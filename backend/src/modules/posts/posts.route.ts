import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth.ts";
import { optionalAuth } from "../../middleware/optional-auth.ts";
import { requireVerified } from "../../middleware/require-verified.ts";
import {
  bookmarkPostController,
  createPostController,
  deletePostController,
  editPostController,
  getPostController,
  listBookmarksController,
  sharePostController,
  unbookmarkPostController,
} from "./posts.controller.ts";
import { likeController, unlikeController } from "./like.controller.ts";
import { uploadPostMedia } from "./post-upload.middleware.ts";
import { attachMediaController, deleteMediaController } from "./post-media.controller.ts";
import { uploadLimiter, writeLimiter } from "../../shared/rate-limit.ts";

export const postsRouter = Router();

postsRouter.get("/bookmarks", requireAuth, listBookmarksController);
postsRouter.get("/:id", optionalAuth, getPostController);
postsRouter.post("/", requireAuth, requireVerified, writeLimiter, createPostController);
postsRouter.patch("/:id", requireAuth, requireVerified, editPostController);
postsRouter.delete("/:id", requireAuth, requireVerified, deletePostController);
postsRouter.post("/:id/like", requireAuth, likeController);
postsRouter.delete("/:id/like", requireAuth, unlikeController);
postsRouter.post("/:id/share", requireAuth, requireVerified, writeLimiter, sharePostController);
postsRouter.post("/:id/bookmark", requireAuth, bookmarkPostController);
postsRouter.delete("/:id/bookmark", requireAuth, unbookmarkPostController);
postsRouter.post("/:id/media", requireAuth, requireVerified, uploadLimiter, uploadPostMedia, attachMediaController);
postsRouter.delete("/:id/media/:mediaId", requireAuth, requireVerified, deleteMediaController);
