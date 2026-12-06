import type { Request, Response, NextFunction } from "express";
import { prisma } from "../../db/prisma.ts";
import { processImage } from "./uploads.service.ts";

export async function coverController(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: { message: "Missing file field 'file'", status: 400 } });
    }
    const userId = req.user!.id;
    const url = await processImage(req.file.buffer, "cover");
    const updated = await prisma.user.update({
      where: { id: userId },
      data: { coverPhotoUrl: url },
      select: { id: true, coverPhotoUrl: true },
    });
    return res.status(200).json(updated);
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("Unsupported file type")) {
      return res.status(400).json({ error: { message: err.message, status: 400 } });
    }
    return next(err);
  }
}