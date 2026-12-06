import type { Request, Response, NextFunction } from "express";
import {
  createCommentSchema,
  commentParamSchema,
  postParamSchema,
  listCommentsQuerySchema,
} from "./comments.schema.ts";
import {
  createComment,
  listComments,
  deleteComment,
} from "./comments.service.ts";

export async function createCommentController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = postParamSchema.safeParse(req.params);
    if (!params.success) {
      return res.status(400).json({ error: { message: "Invalid post id", status: 400 } });
    }
    const parsed = createCommentSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: { message: "Validation failed", status: 400, details: parsed.error.flatten() },
      });
    }

    const result = await createComment(params.data.id, req.user!.id, parsed.data);
    if (!result.ok) {
      const map: Record<string, { status: number; message: string }> = {
        post_not_found: { status: 404, message: "Post not found" },
        parent_not_found: { status: 404, message: "Parent comment not found" },
        parent_is_reply: { status: 400, message: "Cannot reply to a reply (one nesting level only)" },
      };
      const r = map[result.reason];
      return res.status(r.status).json({ error: { message: r.message, status: r.status } });
    }
    return res.status(201).json(result.comment);
  } catch (err) {
    return next(err);
  }
}

export async function listCommentsController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = postParamSchema.safeParse(req.params);
    if (!params.success) {
      return res.status(400).json({ error: { message: "Invalid post id", status: 400 } });
    }
    const query = listCommentsQuerySchema.safeParse(req.query);
    if (!query.success) {
      return res.status(400).json({
        error: { message: "Invalid query", status: 400, details: query.error.flatten() },
      });
    }
    const result = await listComments(params.data.id, req.user?.id ?? null, query.data.cursor, query.data.limit);
    if (!result.ok) {
      return res.status(404).json({ error: { message: "Post not found", status: 404 } });
    }
    return res.status(200).json({ items: result.items, nextCursor: result.nextCursor });
  } catch (err) {
    return next(err);
  }
}

export async function deleteCommentController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = commentParamSchema.safeParse(req.params);
    if (!params.success) {
      return res.status(400).json({ error: { message: "Invalid comment id", status: 400 } });
    }
    const result = await deleteComment(params.data.id, req.user!.id);
    if (!result.ok) {
      const map: Record<string, { status: number; message: string }> = {
        not_found: { status: 404, message: "Comment not found" },
        forbidden: { status: 403, message: "You cannot delete this comment" },
      };
      const r = map[result.reason];
      return res.status(r.status).json({ error: { message: r.message, status: r.status } });
    }
    return res.status(200).json({
      message: result.alreadyDeleted ? "Comment already deleted" : "Comment deleted",
    });
  } catch (err) {
    return next(err);
  }
}