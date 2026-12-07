import multer from "multer";
import type { Request, Response, NextFunction } from "express";
import { validateBufferForCategory, type MediaCategory } from "./file-signatures.ts";

const IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const VIDEO_MIMES = new Set(["video/mp4", "video/quicktime", "video/webm"]);
const AUDIO_MIMES = new Set([
  "audio/mpeg",
  "audio/mp3",
  "audio/mp4",
  "audio/x-m4a",
  "audio/m4a",
  "audio/wav",
  "audio/x-wav",
  "audio/webm",
  "audio/ogg",
]);

export interface ImageUploaderOptions {
  maxBytes?: number;
  fieldName?: string;
  errorPrefix?: string;
}

export function makeImageUploader(options: ImageUploaderOptions = {}) {
  const { maxBytes = 10 * 1024 * 1024, fieldName = "file", errorPrefix = "Unsupported file type" } = options;

  return makeMediaUploader({
    categories: ["image"],
    maxBytes,
    fieldName,
    errorPrefix,
  });
}

export interface MediaUploaderOptions {
  categories: MediaCategory[];
  maxBytes?: number;
  fieldName?: string;
  errorPrefix?: string;
  optional?: boolean;
}

function isMimeAllowed(mime: string, categories: MediaCategory[]): boolean {
  if (categories.includes("image") && IMAGE_MIMES.has(mime)) return true;
  if (categories.includes("video") && VIDEO_MIMES.has(mime)) return true;
  if (categories.includes("audio") && AUDIO_MIMES.has(mime)) return true;
  return false;
}

export function makeMediaUploader(options: MediaUploaderOptions) {
  const {
    categories,
    maxBytes = 200 * 1024 * 1024,
    fieldName = "file",
    errorPrefix = "Unsupported file type",
    optional = false,
  } = options;

  const single = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: 1 },
    fileFilter: (_req, file, cb) => {
      if (!isMimeAllowed(file.mimetype, categories)) {
        return cb(new Error(`${errorPrefix}: ${file.mimetype}`));
      }
      return cb(null, true);
    },
  }).single(fieldName);

  return function uploader(req: Request, res: Response, next: NextFunction) {
    single(req, res, (err: unknown) => {
      if (err) {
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
      }

      if (!req.file) {
        if (optional) return next();
        return res.status(400).json({ error: { message: "File is required", status: 400 } });
      }

      // Magic-byte signature verification (NFR-SEC-009)
      const matched = categories.some(
        (cat) => validateBufferForCategory(req.file!.buffer, cat, req.file!.mimetype).valid,
      );
      if (!matched) {
        return res.status(400).json({
          error: { message: "File content signature does not match allowed media types", status: 400 },
        });
      }

      return next();
    });
  };
}
