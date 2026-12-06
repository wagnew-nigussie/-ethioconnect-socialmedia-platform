import type { Request, Response, NextFunction } from "express";
import { usernameParamSchema } from "./follows.schema.ts";
import {
  followUser,
  unfollowUser,
  listIncomingRequests,
  approveRequest,
  declineRequest,
} from "./follows.service.ts";

export async function followController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = usernameParamSchema.safeParse(req.params);
    if (!params.success) {
      return res.status(400).json({ error: { message: "Invalid username", status: 400 } });
    }
    const result = await followUser(req.user!.id, params.data.username);
    if (!result.ok) {
      const map: Record<string, { status: number; message: string }> = {
        self: { status: 400, message: "You cannot follow yourself" },
        not_found: { status: 404, message: "User not found" },
        blocked: { status: 403, message: "Cannot follow this user" },
        already_following: { status: 200, message: "Already following" },
      };
      const r = map[result.reason];
      return res.status(r.status).json({ error: { message: r.message, status: r.status } });
    }
    return res.status(201).json({ status: result.status });
  } catch (err) {
    return next(err);
  }
}

export async function unfollowController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = usernameParamSchema.safeParse(req.params);
    if (!params.success) {
      return res.status(400).json({ error: { message: "Invalid username", status: 400 } });
    }
    const result = await unfollowUser(req.user!.id, params.data.username);
    if (!result.ok) {
      return res.status(404).json({ error: { message: "User not found", status: 404 } });
    }
    return res.status(200).json({ removed: result.removed });
  } catch (err) {
    return next(err);
  }
}

export async function listRequestsController(req: Request, res: Response, next: NextFunction) {
  try {
    const items = await listIncomingRequests(req.user!.id);
    return res.status(200).json({ items });
  } catch (err) {
    return next(err);
  }
}

export async function approveController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = usernameParamSchema.safeParse(req.params);
    if (!params.success) {
      return res.status(400).json({ error: { message: "Invalid username", status: 400 } });
    }
    const result = await approveRequest(req.user!.id, params.data.username);
    if (!result.ok) {
      return res.status(404).json({ error: { message: "Request not found", status: 404 } });
    }
    return res.status(200).json({ message: "Follow request approved" });
  } catch (err) {
    return next(err);
  }
}

export async function declineController(req: Request, res: Response, next: NextFunction) {
  try {
    const params = usernameParamSchema.safeParse(req.params);
    if (!params.success) {
      return res.status(400).json({ error: { message: "Invalid username", status: 400 } });
    }
    const result = await declineRequest(req.user!.id, params.data.username);
    if (!result.ok) {
      return res.status(404).json({ error: { message: "User not found", status: 404 } });
    }
    return res.status(200).json({ removed: result.removed });
  } catch (err) {
    return next(err);
  }
}