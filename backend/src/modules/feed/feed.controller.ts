import type { Request, Response, NextFunction } from "express";
import { feedQuerySchema } from "./feed.schema.ts";
import { getFeed } from "./feed.service.ts";

export async function feedController(req: Request, res: Response, next: NextFunction) {
  try {
    const query = feedQuerySchema.safeParse(req.query);
    if (!query.success) {
      return res.status(400).json({
        error: { message: "Invalid query", status: 400, details: query.error.flatten() },
      });
    }
    const result = await getFeed(req.user!.id, query.data.cursor, query.data.limit);
    if (!result.ok) {
      return res.status(401).json({ error: { message: "Unauthorized", status: 401 } });
    }
    return res.status(200).json({ items: result.items, nextCursor: result.nextCursor });
  } catch (err) {
    return next(err);
  }
}