import path from "node:path";
import fs from "node:fs/promises";
import crypto from "node:crypto";
import sharp from "sharp";

const ROOT = path.resolve(process.cwd(), "uploads");

export type UploadKind = "avatar" | "cover";

export async function processImage(buffer: Buffer, kind: UploadKind): Promise<string> {
  const dir = kind === "avatar" ? path.join(ROOT, "avatars") : path.join(ROOT, "covers");
  await fs.mkdir(dir, { recursive: true });

  const name = `${crypto.randomUUID()}.jpg`;
  const target = path.join(dir, name);

  const pipeline =
    kind === "avatar"
      ? sharp(buffer).rotate().resize(400, 400, { fit: "cover" }).jpeg({ quality: 85 })
      : sharp(buffer).rotate().resize(1500, 500, { fit: "cover" }).jpeg({ quality: 85 });

  await pipeline.toFile(target);

  return kind === "avatar" ? `/uploads/avatars/${name}` : `/uploads/covers/${name}`;
}