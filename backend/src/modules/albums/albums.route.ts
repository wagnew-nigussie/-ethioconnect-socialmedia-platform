import { Router } from "express";
import path from "node:path";
import fs from "node:fs/promises";
import crypto from "node:crypto";
import sharp from "sharp";
import { z } from "zod";
import { prisma } from "../../db/prisma.ts";
import { requireAuth } from "../../middleware/require-auth.ts";
import { optionalAuth } from "../../middleware/optional-auth.ts";
import { makeImageUploader } from "../../shared/multer.ts";
import { uploadLimiter } from "../../shared/rate-limit.ts";
import { isBlockedBetween } from "../posts/visibility.ts";

export const albumsRouter = Router();
const uploadAlbumImage = makeImageUploader({ maxBytes: 10 * 1024 * 1024 });
const ALBUM_DIR = path.resolve(process.cwd(), "uploads", "albums");

const createAlbumSchema = z.object({
  title: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  visibility: z.enum(["PUBLIC", "FOLLOWERS", "PRIVATE"]).default("PUBLIC"),
});

albumsRouter.get("/", optionalAuth, async (req, res, next) => {
  try {
    const ownerUsername = typeof req.query.username === "string" ? req.query.username : undefined;
    const viewerId = req.user?.id ?? null;

    let ownerId = viewerId ?? undefined;
    if (ownerUsername) {
      const target = await prisma.user.findUnique({
        where: { username: ownerUsername },
        select: { id: true, status: true },
      });
      if (!target || target.status !== "ACTIVE") {
        return res.status(404).json({ error: { message: "User not found", status: 404 } });
      }
      if (viewerId && viewerId !== target.id && (await isBlockedBetween(viewerId, target.id))) {
        return res.status(404).json({ error: { message: "User not found", status: 404 } });
      }
      ownerId = target.id;
    }

    const albums = await prisma.album.findMany({
      where: {
        deletedAt: null,
        ...(ownerId ? { ownerId } : { visibility: "PUBLIC" }),
        ...(ownerId && ownerId !== viewerId ? { visibility: { in: ["PUBLIC", "FOLLOWERS"] } } : {}),
      },
      include: {
        owner: { select: { id: true, username: true, displayName: true, profilePhotoUrl: true } },
        _count: { select: { items: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return res.status(200).json({ items: albums });
  } catch (err) {
    return next(err);
  }
});

albumsRouter.post("/", requireAuth, async (req, res, next) => {
  try {
    const parsed = createAlbumSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: { message: "Validation failed", status: 400 } });
    }
    const album = await prisma.album.create({
      data: {
        ownerId: req.user!.id,
        title: parsed.data.title,
        description: parsed.data.description ?? null,
        visibility: parsed.data.visibility,
      },
    });
    return res.status(201).json(album);
  } catch (err) {
    return next(err);
  }
});

albumsRouter.get("/:id", optionalAuth, async (req, res, next) => {
  try {
    const album = await prisma.album.findUnique({
      where: { id: String(req.params.id) },
      include: {
        owner: { select: { id: true, username: true, displayName: true, profilePhotoUrl: true } },
        items: {
          include: { media: true },
          orderBy: { order: "asc" },
        },
      },
    });
    if (!album || album.deletedAt) {
      return res.status(404).json({ error: { message: "Album not found", status: 404 } });
    }
    const viewerId = req.user?.id ?? null;
    if (album.ownerId !== viewerId) {
      if (viewerId && (await isBlockedBetween(viewerId, album.ownerId))) {
        return res.status(404).json({ error: { message: "Album not found", status: 404 } });
      }
      if (album.visibility === "PRIVATE") {
        return res.status(403).json({ error: { message: "Private album", status: 403 } });
      }
      if (album.visibility === "FOLLOWERS") {
        if (!viewerId) return res.status(403).json({ error: { message: "Followers only", status: 403 } });
        const follow = await prisma.follow.findUnique({
          where: { followerId_followingId: { followerId: viewerId, followingId: album.ownerId } },
          select: { status: true },
        });
        if (!follow || follow.status !== "accepted") {
          return res.status(403).json({ error: { message: "Followers only", status: 403 } });
        }
      }
    }
    return res.status(200).json(album);
  } catch (err) {
    return next(err);
  }
});

albumsRouter.post("/:id/media", requireAuth, uploadLimiter, uploadAlbumImage, async (req, res, next) => {
  try {
    const album = await prisma.album.findUnique({
      where: { id: String(req.params.id) },
      include: { _count: { select: { items: true } } },
    });
    if (!album || album.deletedAt) {
      return res.status(404).json({ error: { message: "Album not found", status: 404 } });
    }
    if (album.ownerId !== req.user!.id) {
      return res.status(403).json({ error: { message: "Forbidden", status: 403 } });
    }
    if (album._count.items >= 200) {
      return res.status(400).json({ error: { message: "Maximum 200 items per album", status: 400 } });
    }

    await fs.mkdir(ALBUM_DIR, { recursive: true });
    const fileName = `${crypto.randomUUID()}.jpg`;
    const info = await sharp(req.file!.buffer)
      .rotate()
      .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 85 })
      .toFile(path.join(ALBUM_DIR, fileName));

    const url = `/uploads/albums/${fileName}`;
    const asset = await prisma.mediaAsset.create({
      data: {
        ownerId: req.user!.id,
        kind: "IMAGE",
        url,
        mimeType: "image/jpeg",
        originalFilename: req.file!.originalname,
        sizeBytes: info.size,
        width: info.width,
        height: info.height,
        visibility: album.visibility,
      },
    });

    await prisma.albumMedia.create({
      data: {
        albumId: album.id,
        mediaId: asset.id,
        order: album._count.items,
      },
    });

    if (!album.coverUrl) {
      await prisma.album.update({ where: { id: album.id }, data: { coverUrl: url } });
    }

    return res.status(201).json(asset);
  } catch (err) {
    return next(err);
  }
});

albumsRouter.delete("/:id", requireAuth, async (req, res, next) => {
  try {
    const album = await prisma.album.findUnique({
      where: { id: String(req.params.id) },
      select: { id: true, ownerId: true, deletedAt: true },
    });
    if (!album || album.deletedAt) {
      return res.status(404).json({ error: { message: "Album not found", status: 404 } });
    }
    if (album.ownerId !== req.user!.id) {
      return res.status(403).json({ error: { message: "Forbidden", status: 403 } });
    }
    await prisma.album.update({ where: { id: album.id }, data: { deletedAt: new Date() } });
    return res.status(200).json({ deleted: true });
  } catch (err) {
    return next(err);
  }
});
