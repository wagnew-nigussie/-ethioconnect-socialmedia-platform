import multer from "multer";
import type { Request, Response, NextFunction } from "express";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);

const single = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED.has(file.mimetype)) {
      return cb(new Error("Unsupported file type. Allowed: JPEG, PNG, WebP."));
    }
    return cb(null, true);
  },
}).single("file");

export function uploadSingleImage(req: Request, res: Response, next: NextFunction) {
  single(req, res, (err: unknown) => {
    if (!err) return next();

    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(413).json({ error: { message: "File too large", status: 413 } });
      }
      return res.status(400).json({ error: { message: err.message, status: 400 } });
    }

    if (err instanceof Error && err.message.startsWith("Unsupported file type")) {
      return res.status(400).json({ error: { message: err.message, status: 400 } });
    }

    return next(err);
  });
}