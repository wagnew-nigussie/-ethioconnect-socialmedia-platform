import path from "node:path";
import fs from "node:fs/promises";
import crypto from "node:crypto";
import sharp from "sharp";
import { prisma } from "../../db/prisma.ts";
import { detectFileSignature } from "../../shared/file-signatures.ts";
import { saveUploadedVideo } from "../../shared/video-processor.ts";

const ROOT = path.resolve(process.cwd(), "uploads");
const POST_DIR = path.join(ROOT, "posts");
const MAX_IMAGES_PER_POST = 10;
const EDIT_WINDOW_MS = 15 * 60 * 1000;

export type AttachResult =
  | {
      ok: true;
      media: { id: string; url: string; kind: string; width: number | null; height: number | null; order: number };
    }
  | { ok: false; reason: "not_found" | "forbidden" | "time_window" | "too_many" | "invalid_media" };

async function processPostImage(buffer: Buffer): Promise<{ url: string; width: number; height: number }> {
  await fs.mkdir(POST_DIR, { recursive: true });
  const name = `${crypto.randomUUID()}.jpg`;
  const target = path.join(POST_DIR, name);

  // sharp.rotate() without withMetadata() strips EXIF / GPS location metadata (FR-MED-002)
  const info = await sharp(buffer)
    .rotate()
    .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 85 })
    .toFile(target);

  return {
    url: `/uploads/posts/${name}`,
    width: info.width ?? 0,
    height: info.height ?? 0,
  };
}

export async function attachMediaToPost(
  postId: string,
  userId: string,
  buffer: Buffer,
  mimeType?: string,
): Promise<AttachResult> {
  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: {
      id: true,
      authorId: true,
      createdAt: true,
      deletedAt: true,
      media: { select: { kind: true } },
    },
  });
  if (!post || post.deletedAt) return { ok: false, reason: "not_found" };
  if (post.authorId !== userId) return { ok: false, reason: "forbidden" };
  if (Date.now() - post.createdAt.getTime() > EDIT_WINDOW_MS) {
    return { ok: false, reason: "time_window" };
  }

  const sig = detectFileSignature(buffer);
  const isVideo = sig?.kind === "video" || Boolean(mimeType?.startsWith("video/"));

  if (isVideo) {
    if (post.media.length > 0) {
      return { ok: false, reason: "too_many" };
    }
    const saved = await saveUploadedVideo(buffer, "posts", sig?.ext ?? "mp4");
    const media = await prisma.postMedia.create({
      data: {
        postId,
        url: saved.url,
        kind: "video",
        order: 0,
      },
      select: { id: true, url: true, kind: true, width: true, height: true, order: true },
    });
    return { ok: true, media };
  }

  if (buffer.length > 10 * 1024 * 1024) {
    return { ok: false, reason: "invalid_media" };
  }
  if (post.media.some((m) => m.kind === "video") || post.media.length >= MAX_IMAGES_PER_POST) {
    return { ok: false, reason: "too_many" };
  }

  const processed = await processPostImage(buffer);
  const media = await prisma.postMedia.create({
    data: {
      postId,
      url: processed.url,
      kind: "image",
      width: processed.width,
      height: processed.height,
      order: post.media.length,
    },
    select: { id: true, url: true, kind: true, width: true, height: true, order: true },
  });

  return { ok: true, media };
}

export type DeleteMediaResult =
  | { ok: true; removed: boolean }
  | { ok: false; reason: "not_found" | "forbidden" | "time_window" };

export async function deleteMediaFromPost(
  postId: string,
  mediaId: string,
  userId: string,
): Promise<DeleteMediaResult> {
  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { id: true, authorId: true, createdAt: true, deletedAt: true },
  });
  if (!post || post.deletedAt) return { ok: false, reason: "not_found" };
  if (post.authorId !== userId) return { ok: false, reason: "forbidden" };
  if (Date.now() - post.createdAt.getTime() > EDIT_WINDOW_MS) {
    return { ok: false, reason: "time_window" };
  }

  const media = await prisma.postMedia.findFirst({
    where: { id: mediaId, postId },
    select: { id: true, url: true },
  });
  if (!media) return { ok: false, reason: "not_found" };

  await prisma.postMedia.delete({ where: { id: media.id } });

  const fileName = path.basename(media.url);
  const diskPath = path.join(POST_DIR, fileName);
  fs.unlink(diskPath).catch(() => {});

  return { ok: true, removed: true };
}
