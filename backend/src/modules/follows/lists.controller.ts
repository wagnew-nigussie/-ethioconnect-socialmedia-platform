import type { Request, Response, NextFunction } from "express";
import { usernameParamSchema, listFollowsQuerySchema } from "./follows.schema.ts";
import { listFollows, type ListDirection } from "./lists.service.ts";

function makeController(direction: ListDirection) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const params = usernameParamSchema.safeParse(req.params);
      if (!params.success) {
        return res.status(400).json({ error: { message: "Invalid username", status: 400 } });
      }
      const query = listFollowsQuerySchema.safeParse(req.query);
      if (!query.success) {
        return res.status(400).json({
          error: { message: "Invalid query", status: 400, details: query.error.flatten() },
        });
      }
      const viewerId = req.user?.id ?? null;
      const result = await listFollows(
        params.data.username,
        direction,
        viewerId,
        query.data.cursor,
        query.data.limit,
      );
      if (!result.ok) {
        const message = result.reason === "not_found" ? "User not found" : "Not found";
        return res.status(404).json({ error: { message, status: 404 } });
      }
      return res.status(200).json({ items: result.items, nextCursor: result.nextCursor });
    } catch (err) {
      return next(err);
    }
  };
}

export const followersController = makeController("followers");
export const followingController = makeController("following");