import type { Request, Response, NextFunction } from "express";
import {
  createPostSchema,
  postIdParamSchema,
  sharePostSchema,
  updatePostSchema,
} from "./posts.schema.ts";
import {
  bookmarkPost,
  createPost,
  editPost,
  getPostById,
  listBookmarks,
  sharePost,
  softDeletePost,
  unbookmarkPost,
} from "./posts.service.ts";

export async function getPostController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = postIdParamSchema.safeParse(req.params);
    if (!params.success) {
      return res.status(400).json({ error: { message: "Invalid post id", status: 400 } });
    }
    const post = await getPostById(params.data.id, req.user?.id ?? null, req.user?.role ?? null);
    if (!post) {
      return res.status(404).json({ error: { message: "Post not found", status: 404 } });
    }
    return res.status(200).json(post);
  } catch (err) {
    return next(err);
  }
}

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
      if (result.reason === "group_forbidden") {
        return res.status(403).json({ error: { message: "Must be an active group member to post", status: 403 } });
      }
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

export async function sharePostController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = postIdParamSchema.safeParse(req.params);
    if (!params.success) {
      return res.status(400).json({ error: { message: "Invalid post id", status: 400 } });
    }
    const parsed = sharePostSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: { message: "Validation failed", status: 400 } });
    }
    const result = await sharePost(params.data.id, req.user!.id, parsed.data);
    if (!result.ok) {
      if (result.reason === "not_shareable") {
        return res.status(403).json({ error: { message: "Only public posts can be shared", status: 403 } });
      }
      return res.status(404).json({ error: { message: "Post not found", status: 404 } });
    }
    return res.status(201).json(result.post);
  } catch (err) {
    return next(err);
  }
}

export async function bookmarkPostController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = postIdParamSchema.safeParse(req.params);
    if (!params.success) {
      return res.status(400).json({ error: { message: "Invalid post id", status: 400 } });
    }
    const result = await bookmarkPost(params.data.id, req.user!.id);
    if (!result.ok) {
      return res.status(404).json({ error: { message: "Post not found", status: 404 } });
    }
    return res.status(200).json({ bookmarked: true });
  } catch (err) {
    return next(err);
  }
}

export async function unbookmarkPostController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = postIdParamSchema.safeParse(req.params);
    if (!params.success) {
      return res.status(400).json({ error: { message: "Invalid post id", status: 400 } });
    }
    await unbookmarkPost(params.data.id, req.user!.id);
    return res.status(200).json({ bookmarked: false });
  } catch (err) {
    return next(err);
  }
}

export async function listBookmarksController(req: Request, res: Response, next: NextFunction) {
  try {
    const cursor = typeof req.query.cursor === "string" ? req.query.cursor : undefined;
    const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 20) || 20));
    const data = await listBookmarks(req.user!.id, cursor, limit);
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
}
