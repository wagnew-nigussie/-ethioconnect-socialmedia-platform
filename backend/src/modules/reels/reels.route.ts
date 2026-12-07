import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../db/prisma.ts";
import { requireAuth } from "../../middleware/require-auth.ts";
import { optionalAuth } from "../../middleware/optional-auth.ts";
import { requireVerified } from "../../middleware/require-verified.ts";
import { makeMediaUploader } from "../../shared/multer.ts";
import { detectFileSignature } from "../../shared/file-signatures.ts";
import { saveUploadedVideo } from "../../shared/video-processor.ts";
import { uploadLimiter } from "../../shared/rate-limit.ts";
import { createNotification } from "../notifications/notifications.service.ts";
import { isBlockedBetween } from "../posts/visibility.ts";

export const reelsRouter = Router();

const uploadReelVideo = makeMediaUploader({
  categories: ["video"],
  maxBytes: 200 * 1024 * 1024,
  errorPrefix: "Unsupported video format",
  optional: true,
});

const createReelSchema = z.object({
  caption: z.string().max(2000).optional(),
  visibility: z.enum(["PUBLIC", "FOLLOWERS", "PRIVATE"]).default("PUBLIC"),
  durationSeconds: z.coerce.number().int().min(1).max(60).optional(),
  mediaUrl: z.string().url().optional(),
});

function extractTags(text?: string | null): string[] {
  if (!text) return [];
  const matches = text.match(/#([\p{L}\p{N}_]+)/gu) ?? [];
  return Array.from(new Set(matches.map((m) => m.slice(1).toLowerCase()))).slice(0, 10);
}

reelsRouter.get("/feed", optionalAuth, async (req, res, next) => {
  try {
    const viewerId = req.user?.id ?? null;
    const cursor = typeof req.query.cursor === "string" ? req.query.cursor : undefined;
    const limit = Math.min(30, Math.max(1, Number(req.query.limit ?? 10) || 10));

    let followingIds: string[] = [];
    if (viewerId) {
      const follows = await prisma.follow.findMany({
        where: { followerId: viewerId, status: "accepted" },
        select: { followingId: true },
      });
      followingIds = follows.map((f) => f.followingId);
    }

    const rows = await prisma.reel.findMany({
      where: {
        deletedAt: null,
        isHidden: false,
        creator: {
          status: "ACTIVE",
          ...(viewerId
            ? {
                blockers: { none: { blockedId: viewerId } },
                blockedBy: { none: { blockerId: viewerId } },
              }
            : {}),
        },
        OR: [
          { visibility: "PUBLIC" },
          ...(viewerId ? [{ creatorId: viewerId }] : []),
          ...(viewerId && followingIds.length > 0
            ? [{ visibility: "FOLLOWERS" as const, creatorId: { in: followingIds } }]
            : []),
        ],
      },
      include: {
        creator: {
          select: { id: true, username: true, displayName: true, fullName: true, profilePhotoUrl: true },
        },
        _count: { select: { likes: true, comments: true } },
        ...(viewerId ? { likes: { where: { userId: viewerId }, select: { id: true } } } : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? page[page.length - 1].id : null;

    const items = page.map((r) => {
      const anyR = r as typeof r & { likes?: unknown[] };
      return {
        id: r.id,
        creatorId: r.creatorId,
        creator: r.creator,
        mediaUrl: r.mediaUrl,
        thumbnailUrl: r.thumbnailUrl,
        durationSeconds: r.durationSeconds,
        caption: r.caption,
        hashtags: r.hashtags,
        visibility: r.visibility,
        viewCount: r.viewCount,
        likeCount: r._count.likes,
        commentCount: r._count.comments,
        likedByMe: Array.isArray(anyR.likes) ? anyR.likes.length > 0 : false,
        createdAt: r.createdAt,
      };
    });

    return res.status(200).json({ items, nextCursor });
  } catch (err) {
    return next(err);
  }
});

reelsRouter.post("/", requireAuth, requireVerified, uploadLimiter, uploadReelVideo, async (req, res, next) => {
  try {
    const parsed = createReelSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: { message: "Validation failed", status: 400 } });
    }

    let mediaUrl = parsed.data.mediaUrl ?? "";
    let thumbnailUrl: string | null = null;
    if (req.file) {
      const sig = detectFileSignature(req.file.buffer);
      const saved = await saveUploadedVideo(req.file.buffer, "reels", sig?.ext ?? "mp4");
      mediaUrl = saved.url;
      thumbnailUrl = saved.thumbnailUrl;
    }

    if (!mediaUrl) {
      return res.status(400).json({ error: { message: "Video file or mediaUrl is required", status: 400 } });
    }

    const reel = await prisma.reel.create({
      data: {
        creatorId: req.user!.id,
        mediaUrl,
        thumbnailUrl,
        durationSeconds: parsed.data.durationSeconds ?? null,
        caption: parsed.data.caption ?? null,
        hashtags: extractTags(parsed.data.caption),
        visibility: parsed.data.visibility,
      },
      include: {
        creator: {
          select: { id: true, username: true, displayName: true, fullName: true, profilePhotoUrl: true },
        },
      },
    });

    return res.status(201).json({ ...reel, likeCount: 0, commentCount: 0, likedByMe: false });
  } catch (err) {
    return next(err);
  }
});

reelsRouter.post("/:id/view", optionalAuth, async (req, res, next) => {
  try {
    const reel = await prisma.reel.findUnique({
      where: { id: String(req.params.id) },
      select: { id: true, deletedAt: true },
    });
    if (!reel || reel.deletedAt) {
      return res.status(404).json({ error: { message: "Reel not found", status: 404 } });
    }
    const updated = await prisma.reel.update({
      where: { id: reel.id },
      data: { viewCount: { increment: 1 } },
      select: { id: true, viewCount: true },
    });
    return res.status(200).json(updated);
  } catch (err) {
    return next(err);
  }
});

reelsRouter.post("/:id/like", requireAuth, async (req, res, next) => {
  try {
    const reel = await prisma.reel.findUnique({
      where: { id: String(req.params.id) },
      select: { id: true, creatorId: true, deletedAt: true, isHidden: true },
    });
    if (!reel || reel.deletedAt || reel.isHidden) {
      return res.status(404).json({ error: { message: "Reel not found", status: 404 } });
    }
    if (await isBlockedBetween(req.user!.id, reel.creatorId)) {
      return res.status(404).json({ error: { message: "Reel not found", status: 404 } });
    }
    const existing = await prisma.reelLike.findUnique({
      where: { reelId_userId: { reelId: reel.id, userId: req.user!.id } },
    });
    if (!existing) {
      await prisma.reelLike.create({ data: { reelId: reel.id, userId: req.user!.id } });
      await createNotification({
        recipientId: reel.creatorId,
        actorId: req.user!.id,
        type: "REEL_LIKE",
        entityType: "reel",
        entityId: reel.id,
      });
    }
    const likeCount = await prisma.reelLike.count({ where: { reelId: reel.id } });
    return res.status(200).json({ liked: true, likeCount });
  } catch (err) {
    return next(err);
  }
});

reelsRouter.delete("/:id/like", requireAuth, async (req, res, next) => {
  try {
    const reelId = String(req.params.id);
    await prisma.reelLike.deleteMany({ where: { reelId, userId: req.user!.id } });
    const likeCount = await prisma.reelLike.count({ where: { reelId } });
    return res.status(200).json({ liked: false, likeCount });
  } catch (err) {
    return next(err);
  }
});

reelsRouter.get("/:id/comments", optionalAuth, async (req, res, next) => {
  try {
    const reelId = String(req.params.id);
    const items = await prisma.reelComment.findMany({
      where: { reelId, deletedAt: null },
      include: {
        author: { select: { id: true, username: true, displayName: true, profilePhotoUrl: true } },
      },
      orderBy: { createdAt: "asc" },
      take: 50,
    });
    return res.status(200).json({ items });
  } catch (err) {
    return next(err);
  }
});

reelsRouter.post("/:id/comments", requireAuth, requireVerified, async (req, res, next) => {
  try {
    const text = String(req.body?.text ?? "").trim();
    if (!text || text.length > 1000) {
      return res.status(400).json({ error: { message: "Comment must be 1-1000 characters", status: 400 } });
    }
    const reel = await prisma.reel.findUnique({
      where: { id: String(req.params.id) },
      select: { id: true, creatorId: true, deletedAt: true, isHidden: true },
    });
    if (!reel || reel.deletedAt || reel.isHidden) {
      return res.status(404).json({ error: { message: "Reel not found", status: 404 } });
    }
    const comment = await prisma.reelComment.create({
      data: { reelId: reel.id, authorId: req.user!.id, text },
      include: {
        author: { select: { id: true, username: true, displayName: true, profilePhotoUrl: true } },
      },
    });
    await createNotification({
      recipientId: reel.creatorId,
      actorId: req.user!.id,
      type: "REEL_COMMENT",
      entityType: "reel",
      entityId: reel.id,
      body: text.slice(0, 120),
    });
    return res.status(201).json(comment);
  } catch (err) {
    return next(err);
  }
});

reelsRouter.delete("/:id", requireAuth, async (req, res, next) => {
  try {
    const reel = await prisma.reel.findUnique({
      where: { id: String(req.params.id) },
      select: { id: true, creatorId: true, deletedAt: true },
    });
    if (!reel || reel.deletedAt) {
      return res.status(404).json({ error: { message: "Reel not found", status: 404 } });
    }
    if (reel.creatorId !== req.user!.id && req.user!.role !== "PLATFORM_ADMIN" && req.user!.role !== "MODERATOR") {
      return res.status(403).json({ error: { message: "Forbidden", status: 403 } });
    }
    await prisma.reel.update({ where: { id: reel.id }, data: { deletedAt: new Date() } });
    return res.status(200).json({ deleted: true });
  } catch (err) {
    return next(err);
  }
});
