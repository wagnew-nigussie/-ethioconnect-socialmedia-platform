import type { Request, Response, NextFunction } from "express";

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  const message = err instanceof Error ? err.message : "Internal Server Error";
  console.error("[error]", err);
  res.status(500).json({ error: { message, status: 500 } });
}
