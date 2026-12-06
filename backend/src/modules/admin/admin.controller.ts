import type { Request, Response } from "express";

export function pingController(req: Request, res: Response) {
  return res.status(200).json({
    ok: true,
    role: req.user?.role ?? "unknown",
    userId: req.user?.id ?? "unknown",
  });
}