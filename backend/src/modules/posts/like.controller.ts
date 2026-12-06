import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { likePost, unlikePost } from "./like.service.ts";

const paramSchema = z.object({ id: z.string().min(1) });

function handle(service: (postId: string, userId: string) => ReturnType<typeof likePost>) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const params = paramSchema.safeParse(req.params);
      if (!params.success) {
        return res.status(400).json({ error: { message: "Invalid post id", status: 400 } });
      }
      const result = await service(params.data.id, req.user!.id);
      if (!result.ok) {
        return res.status(404).json({ error: { message: "Post not found", status: 404 } });
      }
      return res.status(200).json({ liked: result.liked, likeCount: result.likeCount });
    } catch (err) {
      return next(err);
    }
  };
}

export const likeController = handle(likePost);
export const unlikeController = handle(unlikePost);