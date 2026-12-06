import type { Request, Response, NextFunction } from "express";
import { createPostSchema } from "./posts.schema.ts";
import { createPost } from "./posts.service.ts";
import { updatePostSchema, postIdParamSchema } from "./posts.schema.ts";
import { editPost, softDeletePost } from "./posts.service.ts";

export async function editPostController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = postIdParamSchema.safeParse(req.params);
    if (!params.success) {
      return res.status(400).json({ error: { message: "Invalid post id", status: 400 } });
    }
    const parsed = updatePostSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: { message: "Validation failed", status: 400, details: parsed.error.flatten() },
      });
    }

    const userId = req.user!.id;
    const result = await editPost(params.data.id, userId, parsed.data);

    if (!result.ok) {
      const map: Record<string, { status: number; message: string }> = {
        not_found: { status: 404, message: "Post not found" },
        forbidden: { status: 403, message: "You cannot edit this post" },
        time_window: { status: 409, message: "Edit window (15 minutes) has passed" },
      };
      const r = map[result.reason];
      return res.status(r.status).json({ error: { message: r.message, status: r.status } });
    }

    return res.status(200).json(result.post);
  } catch (err) {
    return next(err);
  }
}

export async function deletePostController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = postIdParamSchema.safeParse(req.params);
    if (!params.success) {
      return res.status(400).json({ error: { message: "Invalid post id", status: 400 } });
    }

    const userId = req.user!.id;
    const result = await softDeletePost(params.data.id, userId);

    if (!result.ok) {
      const map: Record<string, { status: number; message: string }> = {
        not_found: { status: 404, message: "Post not found" },
        forbidden: { status: 403, message: "You cannot delete this post" },
      };
      const r = map[result.reason];
      return res.status(r.status).json({ error: { message: r.message, status: r.status } });
    }

    return res.status(200).json({
      message: result.alreadyDeleted ? "Post already deleted" : "Post deleted",
    });
  } catch (err) {
    return next(err);
  }
}
export async function createPostController(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = createPostSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: { message: "Validation failed", status: 400, details: parsed.error.flatten() },
      });
    }

    const authorId = req.user!.id;
    const result = await createPost(authorId, parsed.data);

    if (!result.ok) {
      return res.status(400).json({
        error: {
          message: "Unknown mentions",
          status: 400,
          missing: result.missing,
        },
      });
    }

    return res.status(201).json(result.post);
  } catch (err) {
    return next(err);
  }
}