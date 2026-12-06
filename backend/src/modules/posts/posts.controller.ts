import type { Request, Response, NextFunction } from "express";
import { createPostSchema } from "./posts.schema.ts";
import { createPost } from "./posts.service.ts";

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