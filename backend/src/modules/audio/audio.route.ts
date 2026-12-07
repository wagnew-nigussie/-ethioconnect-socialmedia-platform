import { Router } from "express";
import path from "node:path";
import fs from "node:fs/promises";
import crypto from "node:crypto";
import multer from "multer";
import sharp from "sharp";
import { z } from "zod";
import { prisma } from "../../db/prisma.ts";
import { requireAuth } from "../../middleware/require-auth.ts";
import { optionalAuth } from "../../middleware/optional-auth.ts";
import { requireVerified } from "../../middleware/require-verified.ts";
import { validateBufferForCategory } from "../../shared/file-signatures.ts";
import { uploadLimiter } from "../../shared/rate-limit.ts";
import { createNotification } from "../notifications/notifications.service.ts";
import { isBlockedBetween } from "../posts/visibility.ts";

export const audioRouter = Router();
const AUDIO_DIR = path.resolve(process.cwd(), "uploads", "audio");

const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 30 * 1024 * 1024, files: 2 },
}).fields([
  { name: "audio", maxCount: 1 },
  { name: "cover", maxCount: 1 },
]);

const createTrackSchema = z.object({
  title: z.string().min(1).max(120),
  description: z.string().max(1000).optional(),
  genre: z.string().max(50).optional(),
  language: z.string().max(20).optional(),
  durationSeconds: z.coerce.number().int().min(1).max(600).optional(),
  visibility: z.enum(["PUBLIC", "FOLLOWERS", "PRIVATE"]).default("PUBLIC"),
  rightsConfirmed: z.union([z.literal(true), z.literal("true")]),
  rightsStatement: z.string().min(5).max(500),
  audioUrl: z.string().url().optional(),
});

const playlistSchema = z.object({
  title: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  visibility: z.enum(["PUBLIC", "FOLLOWERS", "PRIVATE"]).default("PUBLIC"),
});

const complaintSchema = z.object({
  claimantName: z.string().min(2).max(120),
  claimantContact: z.string().min(3).max(200),
  workTitle: z.string().min(1).max(200),
  trackId: z.string().optional(),
  trackUrl: z.string().min(1).max(500),
  statement: z.string().min(10).max(2000),
});

audioRouter.get("/tracks", optionalAuth, async (req, res, next) => {
  try {
    const viewerId = req.user?.id ?? null;
    const genre = typeof req.query.genre === "string" && req.query.genre ? req.query.genre : undefined;
    const sort = req.query.sort === "trending" ? "trending" : "recent";

    const tracks = await prisma.audioTrack.findMany({
      where: {
        deletedAt: null,
        isHidden: false,
        visibility: "PUBLIC",
        ...(genre ? { genre } : {}),
        artist: {
          status: "ACTIVE",
          ...(viewerId
            ? {
                blockers: { none: { blockedId: viewerId } },
                blockedBy: { none: { blockerId: viewerId } },
              }
            : {}),
        },
      },
      include: {
        artist: {
          select: { id: true, username: true, displayName: true, fullName: true, profilePhotoUrl: true },
        },
        _count: { select: { likes: true, comments: true } },
        ...(viewerId ? { likes: { where: { userId: viewerId }, select: { id: true } } } : {}),
      },
      orderBy: sort === "trending" ? [{ playCount: "desc" }, { createdAt: "desc" }] : [{ createdAt: "desc" }],
      take: 40,
    });

    const items = tracks.map((t) => {
      const anyT = t as typeof t & { likes?: unknown[] };
      return {
        ...t,
        likeCount: t._count.likes,
        commentCount: t._count.comments,
        likedByMe: Array.isArray(anyT.likes) ? anyT.likes.length > 0 : false,
      };
    });

    return res.status(200).json({ items });
  } catch (err) {
    return next(err);
  }
});

audioRouter.post("/tracks", requireAuth, requireVerified, uploadLimiter, (req, res, next) => {
  audioUpload(req, res, async (err: unknown) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
        return res.status(413).json({ error: { message: "Audio max size is 30 MB", status: 413 } });
      }
      return res.status(400).json({ error: { message: "Upload error", status: 400 } });
    }
    try {
      const parsed = createTrackSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: {
            message: "Title and ownership/distribution rights confirmation are required",
            status: 400,
            details: parsed.error.flatten(),
          },
        });
      }

      const files = req.files as Record<string, Express.Multer.File[]> | undefined;
      const audioFile = files?.audio?.[0];
      const coverFile = files?.cover?.[0];

      let audioUrl = parsed.data.audioUrl ?? "";
      if (audioFile) {
        const sig = validateBufferForCategory(audioFile.buffer, "audio", audioFile.mimetype);
        if (!sig.valid) {
          return res.status(400).json({ error: { message: sig.reason, status: 400 } });
        }
        await fs.mkdir(AUDIO_DIR, { recursive: true });
        const name = `${crypto.randomUUID()}.${sig.ext}`;
        await fs.writeFile(path.join(AUDIO_DIR, name), audioFile.buffer);
        audioUrl = `/uploads/audio/${name}`;
      }

      if (!audioUrl) {
        return res.status(400).json({ error: { message: "Audio file or audioUrl is required", status: 400 } });
      }

      let coverUrl: string | null = null;
      if (coverFile) {
        if (coverFile.buffer.length > 5 * 1024 * 1024) {
          return res.status(413).json({ error: { message: "Cover image max size is 5 MB", status: 413 } });
        }
        const imgSig = validateBufferForCategory(coverFile.buffer, "image", coverFile.mimetype);
        if (!imgSig.valid) {
          return res.status(400).json({ error: { message: imgSig.reason, status: 400 } });
        }
        await fs.mkdir(AUDIO_DIR, { recursive: true });
        const coverName = `${crypto.randomUUID()}-cover.jpg`;
        await sharp(coverFile.buffer)
          .rotate()
          .resize(800, 800, { fit: "cover" })
          .jpeg({ quality: 85 })
          .toFile(path.join(AUDIO_DIR, coverName));
        coverUrl = `/uploads/audio/${coverName}`;
      }

      const track = await prisma.audioTrack.create({
        data: {
          artistId: req.user!.id,
          title: parsed.data.title,
          description: parsed.data.description ?? null,
          genre: parsed.data.genre ?? null,
          language: parsed.data.language ?? "am",
          audioUrl,
          coverUrl,
          durationSeconds: parsed.data.durationSeconds ?? null,
          rightsConfirmed: true,
          rightsStatement: parsed.data.rightsStatement,
          visibility: parsed.data.visibility,
        },
        include: {
          artist: {
            select: { id: true, username: true, displayName: true, fullName: true, profilePhotoUrl: true },
          },
        },
      });

      return res.status(201).json({ ...track, likeCount: 0, commentCount: 0, likedByMe: false });
    } catch (e) {
      return next(e);
    }
  });
});

audioRouter.post("/tracks/:id/play", optionalAuth, async (req, res, next) => {
  try {
    const track = await prisma.audioTrack.findUnique({
      where: { id: String(req.params.id) },
      select: { id: true, deletedAt: true, isHidden: true },
    });
    if (!track || track.deletedAt || track.isHidden) {
      return res.status(404).json({ error: { message: "Track not found", status: 404 } });
    }

    const userId = req.user?.id ?? null;
    const thirtyMinsAgo = new Date(Date.now() - 30 * 60 * 1000);
    let shouldIncrement = true;

    if (userId) {
      const recentPlay = await prisma.audioPlay.findFirst({
        where: { trackId: track.id, userId, playedAt: { gte: thirtyMinsAgo } },
        select: { id: true },
      });
      if (recentPlay) shouldIncrement = false;
    }

    if (shouldIncrement) {
      const [updated] = await prisma.$transaction([
        prisma.audioTrack.update({
          where: { id: track.id },
          data: { playCount: { increment: 1 } },
          select: { id: true, playCount: true },
        }),
        prisma.audioPlay.create({ data: { trackId: track.id, userId } }),
      ]);
      return res.status(200).json({ counted: true, playCount: updated.playCount });
    }

    const current = await prisma.audioTrack.findUnique({
      where: { id: track.id },
      select: { playCount: true },
    });
    return res.status(200).json({ counted: false, playCount: current?.playCount ?? 0 });
  } catch (err) {
    return next(err);
  }
});

audioRouter.post("/tracks/:id/like", requireAuth, async (req, res, next) => {
  try {
    const track = await prisma.audioTrack.findUnique({
      where: { id: String(req.params.id) },
      select: { id: true, artistId: true, deletedAt: true, isHidden: true },
    });
    if (!track || track.deletedAt || track.isHidden) {
      return res.status(404).json({ error: { message: "Track not found", status: 404 } });
    }
    if (await isBlockedBetween(req.user!.id, track.artistId)) {
      return res.status(404).json({ error: { message: "Track not found", status: 404 } });
    }
    const existing = await prisma.audioLike.findUnique({
      where: { trackId_userId: { trackId: track.id, userId: req.user!.id } },
    });
    if (!existing) {
      await prisma.audioLike.create({ data: { trackId: track.id, userId: req.user!.id } });
      await createNotification({
        recipientId: track.artistId,
        actorId: req.user!.id,
        type: "AUDIO_LIKE",
        entityType: "audio_track",
        entityId: track.id,
      });
    }
    const likeCount = await prisma.audioLike.count({ where: { trackId: track.id } });
    return res.status(200).json({ liked: true, likeCount });
  } catch (err) {
    return next(err);
  }
});

audioRouter.delete("/tracks/:id/like", requireAuth, async (req, res, next) => {
  try {
    const trackId = String(req.params.id);
    await prisma.audioLike.deleteMany({ where: { trackId, userId: req.user!.id } });
    const likeCount = await prisma.audioLike.count({ where: { trackId } });
    return res.status(200).json({ liked: false, likeCount });
  } catch (err) {
    return next(err);
  }
});

audioRouter.get("/tracks/:id/comments", optionalAuth, async (req, res, next) => {
  try {
    const items = await prisma.audioComment.findMany({
      where: { trackId: String(req.params.id), deletedAt: null },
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

audioRouter.post("/tracks/:id/comments", requireAuth, requireVerified, async (req, res, next) => {
  try {
    const text = String(req.body?.text ?? "").trim();
    if (!text || text.length > 1000) {
      return res.status(400).json({ error: { message: "Comment must be 1-1000 chars", status: 400 } });
    }
    const track = await prisma.audioTrack.findUnique({
      where: { id: String(req.params.id) },
      select: { id: true, artistId: true, deletedAt: true, isHidden: true },
    });
    if (!track || track.deletedAt || track.isHidden) {
      return res.status(404).json({ error: { message: "Track not found", status: 404 } });
    }
    const comment = await prisma.audioComment.create({
      data: { trackId: track.id, authorId: req.user!.id, text },
      include: {
        author: { select: { id: true, username: true, displayName: true, profilePhotoUrl: true } },
      },
    });
    await createNotification({
      recipientId: track.artistId,
      actorId: req.user!.id,
      type: "AUDIO_COMMENT",
      entityType: "audio_track",
      entityId: track.id,
      body: text.slice(0, 120),
    });
    return res.status(201).json(comment);
  } catch (err) {
    return next(err);
  }
});

audioRouter.delete("/tracks/:id", requireAuth, async (req, res, next) => {
  try {
    const track = await prisma.audioTrack.findUnique({
      where: { id: String(req.params.id) },
      select: { id: true, artistId: true, deletedAt: true },
    });
    if (!track || track.deletedAt) {
      return res.status(404).json({ error: { message: "Track not found", status: 404 } });
    }
    if (track.artistId !== req.user!.id && req.user!.role !== "PLATFORM_ADMIN" && req.user!.role !== "MODERATOR") {
      return res.status(403).json({ error: { message: "Forbidden", status: 403 } });
    }
    await prisma.audioTrack.update({ where: { id: track.id }, data: { deletedAt: new Date() } });
    return res.status(200).json({ deleted: true });
  } catch (err) {
    return next(err);
  }
});

// Playlists
audioRouter.get("/playlists", optionalAuth, async (req, res, next) => {
  try {
    const viewerId = req.user?.id ?? null;
    const playlists = await prisma.playlist.findMany({
      where: {
        deletedAt: null,
        OR: [{ visibility: "PUBLIC" }, ...(viewerId ? [{ ownerId: viewerId }] : [])],
      },
      include: {
        owner: { select: { id: true, username: true, displayName: true, profilePhotoUrl: true } },
        tracks: {
          include: {
            track: {
              include: {
                artist: { select: { id: true, username: true, displayName: true } },
              },
            },
          },
          orderBy: { order: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 30,
    });
    return res.status(200).json({ items: playlists });
  } catch (err) {
    return next(err);
  }
});

audioRouter.post("/playlists", requireAuth, async (req, res, next) => {
  try {
    const parsed = playlistSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: { message: "Validation failed", status: 400 } });
    }
    const playlist = await prisma.playlist.create({
      data: {
        ownerId: req.user!.id,
        title: parsed.data.title,
        description: parsed.data.description ?? null,
        visibility: parsed.data.visibility,
      },
    });
    return res.status(201).json(playlist);
  } catch (err) {
    return next(err);
  }
});

audioRouter.post("/playlists/:id/tracks", requireAuth, async (req, res, next) => {
  try {
    const trackId = String(req.body?.trackId ?? "");
    const playlist = await prisma.playlist.findUnique({
      where: { id: String(req.params.id) },
      include: { _count: { select: { tracks: true } } },
    });
    if (!playlist || playlist.deletedAt) {
      return res.status(404).json({ error: { message: "Playlist not found", status: 404 } });
    }
    if (playlist.ownerId !== req.user!.id) {
      return res.status(403).json({ error: { message: "Forbidden", status: 403 } });
    }
    if (playlist._count.tracks >= 100) {
      return res.status(400).json({ error: { message: "Maximum 100 tracks per playlist", status: 400 } });
    }
    const track = await prisma.audioTrack.findUnique({ where: { id: trackId }, select: { id: true, deletedAt: true } });
    if (!track || track.deletedAt) {
      return res.status(404).json({ error: { message: "Track not found", status: 404 } });
    }
    await prisma.playlistTrack.upsert({
      where: { playlistId_trackId: { playlistId: playlist.id, trackId } },
      update: {},
      create: { playlistId: playlist.id, trackId, order: playlist._count.tracks },
    });
    return res.status(200).json({ added: true });
  } catch (err) {
    return next(err);
  }
});

audioRouter.delete("/playlists/:id/tracks/:trackId", requireAuth, async (req, res, next) => {
  try {
    const playlist = await prisma.playlist.findUnique({
      where: { id: String(req.params.id) },
      select: { id: true, ownerId: true },
    });
    if (!playlist || playlist.ownerId !== req.user!.id) {
      return res.status(403).json({ error: { message: "Forbidden", status: 403 } });
    }
    await prisma.playlistTrack.deleteMany({
      where: { playlistId: playlist.id, trackId: String(req.params.trackId) },
    });
    return res.status(200).json({ removed: true });
  } catch (err) {
    return next(err);
  }
});

// Artist profile (FR-AUD-008)
audioRouter.get("/artists/:username", optionalAuth, async (req, res, next) => {
  try {
    const artist = await prisma.user.findUnique({
      where: { username: String(req.params.username) },
      select: {
        id: true,
        username: true,
        fullName: true,
        displayName: true,
        bio: true,
        profilePhotoUrl: true,
        coverPhotoUrl: true,
        isCreator: true,
        status: true,
        _count: { select: { followers: true } },
      },
    });
    if (!artist || artist.status !== "ACTIVE") {
      return res.status(404).json({ error: { message: "Artist not found", status: 404 } });
    }
    const tracks = await prisma.audioTrack.findMany({
      where: { artistId: artist.id, deletedAt: null, isHidden: false, visibility: "PUBLIC" },
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { likes: true, comments: true } } },
    });
    return res.status(200).json({
      artist: {
        id: artist.id,
        username: artist.username,
        fullName: artist.fullName,
        displayName: artist.displayName,
        bio: artist.bio,
        profilePhotoUrl: artist.profilePhotoUrl,
        coverPhotoUrl: artist.coverPhotoUrl,
        followerCount: artist._count.followers,
      },
      tracks,
    });
  } catch (err) {
    return next(err);
  }
});

// Copyright complaint form (FR-AUD-010)
audioRouter.post("/complaints", optionalAuth, async (req, res, next) => {
  try {
    const parsed = complaintSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: { message: "Validation failed", status: 400 } });
    }
    const complaint = await prisma.copyrightComplaint.create({
      data: {
        reporterId: req.user?.id ?? null,
        claimantName: parsed.data.claimantName,
        claimantContact: parsed.data.claimantContact,
        workTitle: parsed.data.workTitle,
        trackId: parsed.data.trackId ?? null,
        trackUrl: parsed.data.trackUrl,
        statement: parsed.data.statement,
      },
    });
    return res.status(201).json(complaint);
  } catch (err) {
    return next(err);
  }
});
