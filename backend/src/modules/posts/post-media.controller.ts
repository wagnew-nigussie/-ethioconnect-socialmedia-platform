import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { attachMediaToPost, deleteMediaFromPost } from "./post-media.service.ts";

const postParamsSchema = z.object({ id: z.string().min(1) });
const mediaParamsSchema = z.object({ id: z.string().min(1), mediaId: z.string().min(1) });

export async function attachMediaController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = postParamsSchema.safeParse(req.params);
    if (!params.success) {
      return res.status(400).json({ error: { message: "Invalid post id", status: 400 } });
    }
    if (!req.file) {
      return res.status(400).json({ error: { message: "Missing file field 'file'", status: 400 } });
    }
    const result = await attachMediaToPost(
      params.data.id,
      req.user!.id,
      req.file.buffer,
      req.file.mimetype,
    );
    if (!result.ok) {
      const map: Record<string, { status: number; message: string }> = {
        not_found: { status: 404, message: "Post not found" },
        forbidden: { status: 403, message: "You cannot add media to this post" },
        time_window: { status: 409, message: "Edit window (15 minutes) has passed" },
        too_many: { status: 400, message: "Maximum 10 images or 1 video per post" },
        invalid_media: { status: 400, message: "Image exceeds 10 MB limit or is invalid" },
      };
      const r = map[result.reason];
      return res.status(r.status).json({ error: { message: r.message, status: r.status } });
    }
    return res.status(200).json(result.media);
  } catch (err) {
    return next(err);
  }
}

export async function deleteMediaController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = mediaParamsSchema.safeParse(req.params);
    if (!params.success) {
      return res.status(400).json({ error: { message: "Invalid params", status: 400 } });
    }
    const result = await deleteMediaFromPost(params.data.id, params.data.mediaId, req.user!.id);
    if (!result.ok) {
      const map: Record<string, { status: number; message: string }> = {
        not_found: { status: 404, message: "Post or media not found" },
        forbidden: { status: 403, message: "You cannot remove media from this post" },
        time_window: { status: 409, message: "Edit window (15 minutes) has passed" },
      };
      const r = map[result.reason];
      return res.status(r.status).json({ error: { message: r.message, status: r.status } });
    }
    return res.status(200).json({ removed: result.removed });
  } catch (err) {
    return next(err);
  }
}
