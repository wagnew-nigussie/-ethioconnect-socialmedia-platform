import multer from "multer";
import type { Request, Response, NextFunction } from "express";

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);

export interface ImageUploaderOptions {
  maxBytes?: number;
  fieldName?: string;
  errorPrefix?: string;
}

export function makeImageUploader(options: ImageUploaderOptions = {}) {
  const { maxBytes = 5 * 1024 * 1024, fieldName = "file", errorPrefix = "Unsupported file type" } = options;

  const single = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: 1 },
    fileFilter: (_req, file, cb) => {
      if (!ALLOWED.has(file.mimetype)) {
        return cb(new Error(`${errorPrefix}. Allowed: JPEG, PNG, WebP.`));
      }
      return cb(null, true);
    },
  }).single(fieldName);

  return function uploader(req: Request, res: Response, next: NextFunction) {
    single(req, res, (err: unknown) => {
      if (!err) return next();

      if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
          return res.status(413).json({ error: { message: "File too large", status: 413 } });
        }
        return res.status(400).json({ error: { message: err.message, status: 400 } });
      }

      if (err instanceof Error && err.message.startsWith(errorPrefix)) {
        return res.status(400).json({ error: { message: err.message, status: 400 } });
      }

      return next(err);
    });
  };
}