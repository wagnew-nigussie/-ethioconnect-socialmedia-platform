import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { hidePost, unhidePost } from "./admin-posts.service.ts";

const paramSchema = z.object({ id: z.string().min(1) });

export async function hidePostController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = paramSchema.safeParse(req.params);
    if (!params.success) {
      return res.status(400).json({ error: { message: "Invalid post id", status: 400 } });
    }
    const result = await hidePost(params.data.id, req.user!.id, {
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });
    if (!result.ok) {
      return res.status(404).json({ error: { message: "Post not found", status: 404 } });
    }
    return res.status(200).json({ isHidden: result.isHidden, alreadyHidden: result.alreadyHidden });
  } catch (err) {
    return next(err);
  }
}

export async function unhidePostController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = paramSchema.safeParse(req.params);
    if (!params.success) {
      return res.status(400).json({ error: { message: "Invalid post id", status: 400 } });
    }
    const result = await unhidePost(params.data.id, req.user!.id, {
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });
    if (!result.ok) {
      return res.status(404).json({ error: { message: "Post not found", status: 404 } });
    }
    return res.status(200).json({ isHidden: result.isHidden, alreadyHidden: result.alreadyHidden });
  } catch (err) {
    return next(err);
  }
}