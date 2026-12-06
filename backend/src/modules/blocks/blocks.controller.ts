import type { Request, Response, NextFunction } from "express";
import { blockUsernameParamSchema, listBlocksQuerySchema } from "./blocks.schema.ts";
import { blockUser, unblockUser, listBlocks } from "./blocks.service.ts";

export async function blockController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = blockUsernameParamSchema.safeParse(req.params);
    if (!params.success) {
      return res.status(400).json({ error: { message: "Invalid username", status: 400 } });
    }
    const result = await blockUser(req.user!.id, params.data.username);
    if (!result.ok) {
      const map: Record<string, { status: number; message: string }> = {
        self: { status: 400, message: "You cannot block yourself" },
        not_found: { status: 404, message: "User not found" },
      };
      const r = map[result.reason];
      return res.status(r.status).json({ error: { message: r.message, status: r.status } });
    }
    return res.status(200).json({ blocked: true, alreadyBlocked: result.alreadyBlocked });
  } catch (err) {
    return next(err);
  }
}

export async function unblockController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = blockUsernameParamSchema.safeParse(req.params);
    if (!params.success) {
      return res.status(400).json({ error: { message: "Invalid username", status: 400 } });
    }
    const result = await unblockUser(req.user!.id, params.data.username);
    if (!result.ok) {
      return res.status(404).json({ error: { message: "User not found", status: 404 } });
    }
    return res.status(200).json({ blocked: false, removed: result.removed });
  } catch (err) {
    return next(err);
  }
}

export async function listBlocksController(req: Request, res: Response, next: NextFunction) {
  try {
    const query = listBlocksQuerySchema.safeParse(req.query);
    if (!query.success) {
      return res.status(400).json({
        error: { message: "Invalid query", status: 400, details: query.error.flatten() },
      });
    }
    const result = await listBlocks(req.user!.id, query.data.cursor, query.data.limit);
    return res.status(200).json({ items: result.items, nextCursor: result.nextCursor });
  } catch (err) {
    return next(err);
  }
}