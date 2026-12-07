import { Router, type Request, type Response, type NextFunction } from "express";
import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { prisma } from "../../db/prisma.ts";
import { requireRole } from "../../middleware/require-role.ts";
import { audit } from "../auth/audit.ts";
import { createNotification } from "../notifications/notifications.service.ts";

export const adminExtraRouter = Router();

async function getDirectorySizeBytes(dirPath: string): Promise<number> {
  try {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    let total = 0;
    for (const entry of entries) {
      const full = path.join(dirPath, entry.name);
      if (entry.isDirectory()) total += await getDirectorySizeBytes(full);
      else if (entry.isFile()) {
        const stat = await fs.stat(full);
        total += stat.size;
      }
    }
    return total;
  } catch {
    return 0;
  }
}

adminExtraRouter.get("/analytics", ...requireRole("PLATFORM_ADMIN", "MODERATOR"), async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const cutoff24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [
      totalUsers,
      newRegistrationsToday,
      dailyActiveUsers,
      postsToday,
      openReports,
      overdueReports24h,
      storageBytes,
    ] = await Promise.all([
      prisma.user.count({ where: { deletedAt: null } }),
      prisma.user.count({ where: { createdAt: { gte: startOfDay } } }),
      prisma.user.count({ where: { lastActiveAt: { gte: cutoff24h } } }),
      prisma.post.count({ where: { createdAt: { gte: startOfDay }, deletedAt: null } }),
      prisma.report.count({ where: { status: { in: ["pending", "escalated"] } } }),
      prisma.report.count({ where: { status: { in: ["pending", "escalated"] }, createdAt: { lt: cutoff24h } } }),
      getDirectorySizeBytes(path.resolve(process.cwd(), "uploads")),
    ]);

    return res.status(200).json({
      totalUsers,
      newRegistrationsToday,
      dailyActiveUsers,
      postsToday,
      openReports,
      overdueReports24h,
      storageBytes,
    });
  } catch (err) {
    return next(err);
  }
});

adminExtraRouter.get("/users", ...requireRole("PLATFORM_ADMIN", "MODERATOR"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const status = typeof req.query.status === "string" && req.query.status ? req.query.status : undefined;
    const role = typeof req.query.role === "string" && req.query.role ? req.query.role : undefined;

    const users = await prisma.user.findMany({
      where: {
        ...(status ? { status: status as never } : {}),
        ...(role ? { role: role as never } : {}),
        ...(q
          ? {
              OR: [
                { username: { contains: q, mode: "insensitive" } },
                { email: { contains: q, mode: "insensitive" } },
                { fullName: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        username: true,
        email: true,
        fullName: true,
        displayName: true,
        role: true,
        status: true,
        isCreator: true,
        suspendedUntil: true,
        createdAt: true,
        lastActiveAt: true,
        _count: { select: { posts: true, reports: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return res.status(200).json({ items: users });
  } catch (err) {
    return next(err);
  }
});

const roleSchema = z.object({
  role: z.enum(["USER", "CREATOR", "GROUP_ADMIN", "MODERATOR", "PLATFORM_ADMIN"]),
});

adminExtraRouter.patch("/users/:id/role", ...requireRole("PLATFORM_ADMIN"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = roleSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: { message: "Invalid role", status: 400 } });
    }
    const targetId = String(req.params.id);
    const existing = await prisma.user.findUnique({ where: { id: targetId }, select: { id: true, role: true } });
    if (!existing) return res.status(404).json({ error: { message: "User not found", status: 404 } });

    const updated = await prisma.user.update({
      where: { id: targetId },
      data: { role: parsed.data.role },
      select: { id: true, username: true, role: true },
    });

    await audit({
      userId: req.user!.id,
      action: "user.role_changed",
      metadata: { targetUserId: targetId, from: existing.role, to: parsed.data.role },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });

    return res.status(200).json(updated);
  } catch (err) {
    return next(err);
  }
});

adminExtraRouter.post("/reports/:id/assign", ...requireRole("PLATFORM_ADMIN", "MODERATOR"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const reportId = String(req.params.id);
    const moderatorId = typeof req.body?.moderatorId === "string" ? req.body.moderatorId : req.user!.id;
    const updated = await prisma.report.update({
      where: { id: reportId },
      data: { assignedModeratorId: moderatorId },
      select: { id: true, assignedModeratorId: true },
    });
    return res.status(200).json(updated);
  } catch (err) {
    return next(err);
  }
});

adminExtraRouter.post("/reports/:id/appeal-review", ...requireRole("PLATFORM_ADMIN", "MODERATOR"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const reportId = String(req.params.id);
    const decision = req.body?.decision === "upheld" ? "upheld" : "overturned";
    const notes = String(req.body?.notes ?? "").trim();

    const report = await prisma.report.findUnique({ where: { id: reportId } });
    if (!report || !report.appealedAt) {
      return res.status(404).json({ error: { message: "Appeal not found", status: 404 } });
    }
    if (report.reviewedById === req.user!.id) {
      return res.status(403).json({
        error: { message: "Appeal must be reviewed by a different moderator", status: 403 },
      });
    }

    const updated = await prisma.report.update({
      where: { id: reportId },
      data: {
        appealStatus: decision,
        appealReviewedById: req.user!.id,
        appealNotes: notes || null,
        ...(decision === "overturned" ? { status: "dismissed" } : {}),
      },
    });

    if (decision === "overturned" && report.targetType === "post") {
      await prisma.post.updateMany({
        where: { id: report.targetId },
        data: { isHidden: false, deletedAt: null },
      });
    }

    await audit({
      userId: req.user!.id,
      action: "report.appeal_reviewed",
      metadata: { reportId, decision, notes },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });

    return res.status(200).json(updated);
  } catch (err) {
    return next(err);
  }
});

adminExtraRouter.get("/complaints", ...requireRole("PLATFORM_ADMIN", "MODERATOR"), async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const items = await prisma.copyrightComplaint.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return res.status(200).json({ items });
  } catch (err) {
    return next(err);
  }
});

adminExtraRouter.patch("/complaints/:id", ...requireRole("PLATFORM_ADMIN", "MODERATOR"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const status = String(req.body?.status ?? "reviewed");
    const notes = typeof req.body?.notes === "string" ? req.body.notes : null;
    const complaint = await prisma.copyrightComplaint.update({
      where: { id: String(req.params.id) },
      data: { status, notes, reviewedAt: new Date() },
    });
    if (status === "actioned" && complaint.trackId) {
      const track = await prisma.audioTrack.update({
        where: { id: complaint.trackId },
        data: { isHidden: true },
      });
      await createNotification({
        recipientId: track.artistId,
        actorId: req.user!.id,
        type: "MODERATION_ACTION",
        entityType: "audio_track",
        entityId: track.id,
        title: "Audio track hidden due to copyright complaint",
        body: notes ?? complaint.workTitle,
      });
    }
    return res.status(200).json(complaint);
  } catch (err) {
    return next(err);
  }
});

adminExtraRouter.get("/settings", ...requireRole("PLATFORM_ADMIN"), async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const [settings, flags] = await Promise.all([
      prisma.systemSetting.findMany({ orderBy: { key: "asc" } }),
      prisma.featureFlag.findMany({ orderBy: { key: "asc" } }),
    ]);
    return res.status(200).json({ settings, featureFlags: flags });
  } catch (err) {
    return next(err);
  }
});

adminExtraRouter.patch("/settings", ...requireRole("PLATFORM_ADMIN"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const key = String(req.body?.key ?? "").trim();
    const value = req.body?.value;
    if (!key || value === undefined) {
      return res.status(400).json({ error: { message: "key and value required", status: 400 } });
    }
    const updated = await prisma.systemSetting.upsert({
      where: { key },
      update: { value, updatedById: req.user!.id },
      create: { key, value, updatedById: req.user!.id },
    });
    await audit({
      userId: req.user!.id,
      action: "system.setting_updated",
      metadata: { key, value },
    });
    return res.status(200).json(updated);
  } catch (err) {
    return next(err);
  }
});

adminExtraRouter.patch("/feature-flags/:key", ...requireRole("PLATFORM_ADMIN"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const key = String(req.params.key);
    const isEnabled = Boolean(req.body?.isEnabled);
    const updated = await prisma.featureFlag.upsert({
      where: { key },
      update: { isEnabled },
      create: { key, isEnabled },
    });
    await audit({
      userId: req.user!.id,
      action: "system.feature_flag_updated",
      metadata: { key, isEnabled },
    });
    return res.status(200).json(updated);
  } catch (err) {
    return next(err);
  }
});
