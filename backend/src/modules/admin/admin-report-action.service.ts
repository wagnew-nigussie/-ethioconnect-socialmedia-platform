import { prisma } from "../../db/prisma.ts";
import { audit } from "../auth/audit.ts";
import { createNotification } from "../notifications/notifications.service.ts";

export type ReportStatus = "reviewed" | "actioned" | "dismissed" | "escalated";
export type ModerationDecision = "warn" | "hide" | "remove" | "restore" | "dismiss" | "escalate";

export type ActionReportResult =
  | { ok: true; report: unknown }
  | { ok: false; reason: "not_found" | "conflict_of_interest" };

export const reportActionSelect = {
  id: true,
  targetType: true,
  targetId: true,
  reason: true,
  details: true,
  status: true,
  notes: true,
  createdAt: true,
  reviewedAt: true,
  reviewedById: true,
  reporter: {
    select: { id: true, username: true, displayName: true },
  },
} as const;

async function resolveTargetOwnerId(targetType: string, targetId: string): Promise<string | null> {
  if (targetType === "profile") return targetId;
  if (targetType === "post") {
    return (await prisma.post.findUnique({ where: { id: targetId }, select: { authorId: true } }))?.authorId ?? null;
  }
  if (targetType === "comment") {
    return (await prisma.comment.findUnique({ where: { id: targetId }, select: { authorId: true } }))?.authorId ?? null;
  }
  if (targetType === "reel") {
    return (await prisma.reel.findUnique({ where: { id: targetId }, select: { creatorId: true } }))?.creatorId ?? null;
  }
  if (targetType === "audio_track") {
    return (await prisma.audioTrack.findUnique({ where: { id: targetId }, select: { artistId: true } }))?.artistId ?? null;
  }
  if (targetType === "story") {
    return (await prisma.story.findUnique({ where: { id: targetId }, select: { authorId: true } }))?.authorId ?? null;
  }
  if (targetType === "message") {
    return (await prisma.message.findUnique({ where: { id: targetId }, select: { senderId: true } }))?.senderId ?? null;
  }
  if (targetType === "group") {
    return (await prisma.group.findUnique({ where: { id: targetId }, select: { ownerId: true } }))?.ownerId ?? null;
  }
  return null;
}

async function applyContentAction(targetType: string, targetId: string, action: ModerationDecision) {
  if (action === "hide" || action === "remove") {
    const isDelete = action === "remove";
    if (targetType === "post") {
      await prisma.post.updateMany({
        where: { id: targetId },
        data: { isHidden: true, ...(isDelete ? { deletedAt: new Date() } : {}) },
      });
    } else if (targetType === "reel") {
      await prisma.reel.updateMany({
        where: { id: targetId },
        data: { isHidden: true, ...(isDelete ? { deletedAt: new Date() } : {}) },
      });
    } else if (targetType === "audio_track") {
      await prisma.audioTrack.updateMany({
        where: { id: targetId },
        data: { isHidden: true, ...(isDelete ? { deletedAt: new Date() } : {}) },
      });
    } else if (targetType === "story") {
      await prisma.story.updateMany({
        where: { id: targetId },
        data: { isHidden: true, ...(isDelete ? { deletedAt: new Date() } : {}) },
      });
    } else if (targetType === "comment" && isDelete) {
      await prisma.comment.updateMany({
        where: { id: targetId },
        data: { deletedAt: new Date() },
      });
    }
  } else if (action === "restore") {
    if (targetType === "post") {
      await prisma.post.updateMany({ where: { id: targetId }, data: { isHidden: false, deletedAt: null } });
    } else if (targetType === "reel") {
      await prisma.reel.updateMany({ where: { id: targetId }, data: { isHidden: false, deletedAt: null } });
    } else if (targetType === "audio_track") {
      await prisma.audioTrack.updateMany({ where: { id: targetId }, data: { isHidden: false, deletedAt: null } });
    } else if (targetType === "story") {
      await prisma.story.updateMany({ where: { id: targetId }, data: { isHidden: false } });
    }
  }
}

export async function actionReport(
  reportId: string,
  moderatorId: string,
  statusOrAction: { status?: ReportStatus; action?: ModerationDecision; notes?: string; reason?: string },
  meta: { ipAddress?: string; userAgent?: string } = {},
): Promise<ActionReportResult> {
  const existing = await prisma.report.findUnique({
    where: { id: reportId },
    select: { id: true, status: true, targetType: true, targetId: true },
  });
  if (!existing) return { ok: false, reason: "not_found" };

  // BR-025: Moderator may not review a report concerning their own content or account
  const ownerId = await resolveTargetOwnerId(existing.targetType, existing.targetId);
  if (ownerId && ownerId === moderatorId) {
    return { ok: false, reason: "conflict_of_interest" };
  }

  const action = statusOrAction.action;
  const resolvedStatus: ReportStatus =
    statusOrAction.status ??
    (action === "dismiss"
      ? "dismissed"
      : action === "escalate"
        ? "escalated"
        : "actioned");

  const reasonText = (statusOrAction.reason ?? statusOrAction.notes ?? resolvedStatus).trim() || resolvedStatus;

  if (action) {
    await applyContentAction(existing.targetType, existing.targetId, action);
  }

  const report = await prisma.report.update({
    where: { id: reportId },
    data: {
      status: resolvedStatus,
      notes: reasonText,
      reviewedAt: new Date(),
      reviewedById: moderatorId,
    },
    select: reportActionSelect,
  });

  await prisma.moderationAction.create({
    data: {
      reportId,
      moderatorId,
      action: action ?? resolvedStatus,
      targetType: existing.targetType,
      targetId: existing.targetId,
      reason: reasonText,
    },
  });

  if (ownerId && ownerId !== moderatorId && action && action !== "dismiss") {
    await createNotification({
      recipientId: ownerId,
      actorId: moderatorId,
      type: "MODERATION_ACTION",
      entityType: existing.targetType,
      entityId: existing.targetId,
      title: `Moderation action: ${action}`,
      body: reasonText,
    });
  }

  await audit({
    userId: moderatorId,
    action: "report.status_changed",
    metadata: {
      reportId,
      from: existing.status,
      to: resolvedStatus,
      moderationAction: action ?? null,
      notes: reasonText,
    },
    ...meta,
  });

  return { ok: true, report };
}

export async function autoActionReportsForTarget(
  targetType: string,
  targetId: string,
  moderatorId: string,
  notes?: string,
): Promise<number> {
  const pending = await prisma.report.findMany({
    where: { targetType, targetId, status: "pending" },
    select: { id: true, status: true },
  });
  if (pending.length === 0) return 0;

  const now = new Date();
  await prisma.report.updateMany({
    where: { id: { in: pending.map((r) => r.id) } },
    data: {
      status: "actioned",
      notes: notes ?? null,
      reviewedAt: now,
      reviewedById: moderatorId,
    },
  });

  for (const r of pending) {
    await audit({
      userId: moderatorId,
      action: "report.status_changed",
      metadata: {
        reportId: r.id,
        from: r.status,
        to: "actioned",
        notes: notes ?? null,
        auto: true,
      },
    });
  }

  return pending.length;
}
