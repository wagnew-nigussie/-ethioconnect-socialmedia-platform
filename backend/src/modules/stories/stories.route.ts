import { Router } from "express";
import path from "node:path";
import fs from "node:fs/promises";
import crypto from "node:crypto";
import sharp from "sharp";
import { z } from "zod";
import { prisma } from "../../db/prisma.ts";
import { requireAuth } from "../../middleware/require-auth.ts";
import { requireVerified } from "../../middleware/require-verified.ts";
import { makeMediaUploader } from "../../shared/multer.ts";
import { detectFileSignature } from "../../shared/file-signatures.ts";
import { saveUploadedVideo } from "../../shared/video-processor.ts";
import { uploadLimiter } from "../../shared/rate-limit.ts";
import { isBlockedBetween } from "../posts/visibility.ts";

export const storiesRouter = Router();

const ALLOWED_EMOJIS = new Set(["❤️", "🔥", "😂", "😮", "😢", "👏"]);
const STORY_DIR = path.resolve(process.cwd(), "uploads", "stories");

const uploadStoryMedia = makeMediaUploader({
  categories: ["image", "video"],
  maxBytes: 50 * 1024 * 1024,
  errorPrefix: "Unsupported story media",
});

const createStorySchema = z.object({
  caption: z.string().max(500).optional(),
  visibility: z.enum(["PUBLIC", "FOLLOWERS"]).default("FOLLOWERS"),
});

storiesRouter.get("/tray", requireAuth, async (req, res, next) => {
  try {
    const viewerId = req.user!.id;
    const now = new Date();

    const follows = await prisma.follow.findMany({
      where: { followerId: viewerId, status: "accepted" },
      select: { followingId: true },
    });
    const followingIds = follows.map((f) => f.followingId);

    const stories = await prisma.story.findMany({
      where: {
        deletedAt: null,
        isHidden: false,
        expiresAt: { gt: now },
        author: {
          status: "ACTIVE",
          blockers: { none: { blockedId: viewerId } },
          blockedBy: { none: { blockerId: viewerId } },
        },
        OR: [
          { authorId: viewerId },
          { visibility: "PUBLIC" },
          ...(followingIds.length > 0
            ? [{ visibility: "FOLLOWERS" as const, authorId: { in: followingIds } }]
            : []),
        ],
      },
      include: {
        author: {
          select: { id: true, username: true, displayName: true, fullName: true, profilePhotoUrl: true },
        },
        views: { where: { viewerId }, select: { viewedAt: true } },
        reactions: { where: { userId: viewerId }, select: { emoji: true } },
        _count: { select: { views: true, reactions: true } },
      },
      orderBy: { createdAt: "asc" },
    });

    // Group by author; unseen authors first (FR-STO-006)
    const groupsMap = new Map<
      string,
      {
        author: { id: string; username: string; displayName: string | null; fullName: string; profilePhotoUrl: string | null };
        hasUnseen: boolean;
        stories: Array<{
          id: string;
          mediaUrl: string;
          mediaKind: string;
          caption: string | null;
          visibility: string;
          expiresAt: Date;
          createdAt: Date;
          seenByMe: boolean;
          myReaction: string | null;
          viewCount: number;
          reactionCount: number;
        }>;
      }
    >();

    for (const s of stories) {
      const seenByMe = s.views.length > 0;
      let group = groupsMap.get(s.authorId);
      if (!group) {
        group = { author: s.author, hasUnseen: false, stories: [] };
        groupsMap.set(s.authorId, group);
      }
      if (!seenByMe && s.authorId !== viewerId) group.hasUnseen = true;
      group.stories.push({
        id: s.id,
        mediaUrl: s.mediaUrl,
        mediaKind: s.mediaKind,
        caption: s.caption,
        visibility: s.visibility,
        expiresAt: s.expiresAt,
        createdAt: s.createdAt,
        seenByMe,
        myReaction: s.reactions[0]?.emoji ?? null,
        viewCount: s._count.views,
        reactionCount: s._count.reactions,
      });
    }

    const tray = Array.from(groupsMap.values()).sort((a, b) => {
      if (a.author.id === viewerId) return -1;
      if (b.author.id === viewerId) return 1;
      return Number(b.hasUnseen) - Number(a.hasUnseen);
    });

    return res.status(200).json({ tray });
  } catch (err) {
    return next(err);
  }
});

storiesRouter.post("/", requireAuth, requireVerified, uploadLimiter, uploadStoryMedia, async (req, res, next) => {
  try {
    const parsed = createStorySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: { message: "Validation failed", status: 400 } });
    }

    const sig = detectFileSignature(req.file!.buffer);
    const isVideo = sig?.kind === "video" || req.file!.mimetype.startsWith("video/");
    let mediaUrl: string;
    let mediaKind: "image" | "video";

    if (isVideo) {
      const saved = await saveUploadedVideo(req.file!.buffer, "stories", sig?.ext ?? "mp4");
      mediaUrl = saved.url;
      mediaKind = "video";
    } else {
      if (req.file!.buffer.length > 10 * 1024 * 1024) {
        return res.status(413).json({ error: { message: "Story photo max size is 10 MB", status: 413 } });
      }
      await fs.mkdir(STORY_DIR, { recursive: true });
      const name = `${crypto.randomUUID()}.jpg`;
      await sharp(req.file!.buffer)
        .rotate()
        .resize(1080, 1920, { fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 85 })
        .toFile(path.join(STORY_DIR, name));
      mediaUrl = `/uploads/stories/${name}`;
      mediaKind = "image";
    }

    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const story = await prisma.story.create({
      data: {
        authorId: req.user!.id,
        mediaUrl,
        mediaKind,
        caption: parsed.data.caption ?? null,
        visibility: parsed.data.visibility,
        expiresAt,
      },
    });

    return res.status(201).json(story);
  } catch (err) {
    return next(err);
  }
});

storiesRouter.post("/:id/view", requireAuth, async (req, res, next) => {
  try {
    const story = await prisma.story.findUnique({
      where: { id: String(req.params.id) },
      select: { id: true, authorId: true, expiresAt: true, deletedAt: true, isHidden: true },
    });
    if (!story || story.deletedAt || story.isHidden || story.expiresAt.getTime() <= Date.now()) {
      return res.status(404).json({ error: { message: "Story not found or expired", status: 404 } });
    }
    if (await isBlockedBetween(req.user!.id, story.authorId)) {
      return res.status(404).json({ error: { message: "Story not found", status: 404 } });
    }
    await prisma.storyView.upsert({
      where: { storyId_viewerId: { storyId: story.id, viewerId: req.user!.id } },
      update: {},
      create: { storyId: story.id, viewerId: req.user!.id },
    });
    return res.status(200).json({ viewed: true });
  } catch (err) {
    return next(err);
  }
});

storiesRouter.post("/:id/react", requireAuth, async (req, res, next) => {
  try {
    const emoji = String(req.body?.emoji ?? "");
    if (!ALLOWED_EMOJIS.has(emoji)) {
      return res.status(400).json({
        error: { message: "Reaction must be one of ❤️, 🔥, 😂, 😮, 😢, 👏", status: 400 },
      });
    }
    const story = await prisma.story.findUnique({
      where: { id: String(req.params.id) },
      select: { id: true, authorId: true, expiresAt: true, deletedAt: true, isHidden: true },
    });
    if (!story || story.deletedAt || story.isHidden || story.expiresAt.getTime() <= Date.now()) {
      return res.status(404).json({ error: { message: "Story not found or expired", status: 404 } });
    }
    if (await isBlockedBetween(req.user!.id, story.authorId)) {
      return res.status(404).json({ error: { message: "Story not found", status: 404 } });
    }
    await prisma.storyReaction.upsert({
      where: { storyId_userId: { storyId: story.id, userId: req.user!.id } },
      update: { emoji },
      create: { storyId: story.id, userId: req.user!.id, emoji },
    });
    return res.status(200).json({ emoji });
  } catch (err) {
    return next(err);
  }
});

storiesRouter.get("/:id/viewers", requireAuth, async (req, res, next) => {
  try {
    const story = await prisma.story.findUnique({
      where: { id: String(req.params.id) },
      select: { id: true, authorId: true, expiresAt: true, deletedAt: true },
    });
    if (!story || story.deletedAt || story.expiresAt.getTime() <= Date.now()) {
      return res.status(404).json({ error: { message: "Story not found or expired", status: 404 } });
    }
    if (story.authorId !== req.user!.id) {
      return res.status(403).json({ error: { message: "Only story owner can view viewers", status: 403 } });
    }

    const [views, reactions] = await Promise.all([
      prisma.storyView.findMany({
        where: { storyId: story.id },
        include: {
          viewer: { select: { id: true, username: true, displayName: true, profilePhotoUrl: true } },
        },
        orderBy: { viewedAt: "desc" },
      }),
      prisma.storyReaction.findMany({
        where: { storyId: story.id },
        include: {
          user: { select: { id: true, username: true, displayName: true } },
        },
      }),
    ]);

    return res.status(200).json({ views, reactions });
  } catch (err) {
    return next(err);
  }
});

storiesRouter.delete("/:id", requireAuth, async (req, res, next) => {
  try {
    const story = await prisma.story.findUnique({
      where: { id: String(req.params.id) },
      select: { id: true, authorId: true, deletedAt: true },
    });
    if (!story || story.deletedAt) {
      return res.status(404).json({ error: { message: "Story not found", status: 404 } });
    }
    if (story.authorId !== req.user!.id) {
      return res.status(403).json({ error: { message: "Forbidden", status: 403 } });
    }
    await prisma.story.update({ where: { id: story.id }, data: { deletedAt: new Date() } });
    return res.status(200).json({ deleted: true });
  } catch (err) {
    return next(err);
  }
});
