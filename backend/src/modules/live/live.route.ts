import { Router } from "express";
import { prisma } from "../../db/prisma.ts";
import { requireAuth } from "../../middleware/require-auth.ts";
import { optionalAuth } from "../../middleware/optional-auth.ts";
import { getIo } from "../../sockets/socket.server.ts";

export const liveRouter = Router();

async function isLiveEnabled(): Promise<boolean> {
  const flag = await prisma.featureFlag.findUnique({ where: { key: "live_streaming" } });
  return Boolean(flag?.isEnabled);
}

liveRouter.get("/", optionalAuth, async (_req, res, next) => {
  try {
    const enabled = await isLiveEnabled();
    const streams = enabled
      ? await prisma.liveStream.findMany({
          where: { status: "LIVE", visibility: "PUBLIC" },
          include: {
            host: { select: { id: true, username: true, displayName: true, profilePhotoUrl: true } },
          },
          orderBy: { startedAt: "desc" },
        })
      : [];
    return res.status(200).json({ enabled, items: streams });
  } catch (err) {
    return next(err);
  }
});

liveRouter.post("/", requireAuth, async (req, res, next) => {
  try {
    if (!(await isLiveEnabled())) {
      return res.status(503).json({
        error: { message: "Live streaming is currently disabled by administrator feature flag", status: 503 },
      });
    }
    const title = String(req.body?.title ?? "").trim();
    if (!title || title.length > 120) {
      return res.status(400).json({ error: { message: "Title must be 1-120 characters", status: 400 } });
    }
    const stream = await prisma.liveStream.create({
      data: {
        hostId: req.user!.id,
        title,
        description: typeof req.body?.description === "string" ? req.body.description : null,
      },
    });
    return res.status(201).json(stream);
  } catch (err) {
    return next(err);
  }
});

liveRouter.post("/:id/end", requireAuth, async (req, res, next) => {
  try {
    const stream = await prisma.liveStream.findUnique({ where: { id: String(req.params.id) } });
    if (!stream) return res.status(404).json({ error: { message: "Stream not found", status: 404 } });
    if (stream.hostId !== req.user!.id && req.user!.role !== "PLATFORM_ADMIN" && req.user!.role !== "MODERATOR") {
      return res.status(403).json({ error: { message: "Forbidden", status: 403 } });
    }
    const updated = await prisma.liveStream.update({
      where: { id: stream.id },
      data: { status: "ENDED", endedAt: new Date() },
    });
    return res.status(200).json(updated);
  } catch (err) {
    return next(err);
  }
});

liveRouter.post("/:id/comments", requireAuth, async (req, res, next) => {
  try {
    const content = String(req.body?.content ?? "").trim();
    if (!content || content.length > 500) {
      return res.status(400).json({ error: { message: "Comment must be 1-500 chars", status: 400 } });
    }
    const comment = await prisma.liveComment.create({
      data: { streamId: String(req.params.id), userId: req.user!.id, content },
      include: { user: { select: { id: true, username: true, displayName: true } } },
    });
    getIo()?.to(`live:${req.params.id}`).emit("live:comment", { streamId: req.params.id, comment });
    return res.status(201).json(comment);
  } catch (err) {
    return next(err);
  }
});
