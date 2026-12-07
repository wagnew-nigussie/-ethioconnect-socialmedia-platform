import { prisma } from "../../db/prisma.ts";
import { reportListItemSelect, type CreateReportInput } from "./reports.schema.ts";

export type CreateReportResult =
  | { ok: true; id: string; autoHidden: boolean }
  | { ok: false; reason: "target_not_found" | "duplicate" };

async function targetExists(
  input: CreateReportInput,
): Promise<{ found: boolean; postId?: string; commentId?: string }> {
  if (input.targetType === "post") {
    const p = await prisma.post.findUnique({ where: { id: input.targetId }, select: { id: true } });
    return { found: !!p, postId: p?.id };
  }
  if (input.targetType === "comment") {
    const c = await prisma.comment.findUnique({
      where: { id: input.targetId },
      select: { id: true, postId: true },
    });
    return { found: !!c, postId: c?.postId, commentId: c?.id };
  }
  if (input.targetType === "profile") {
    const u = await prisma.user.findUnique({ where: { id: input.targetId }, select: { id: true } });
    return { found: !!u };
  }
  if (input.targetType === "media") {
    const m = await prisma.postMedia.findUnique({
      where: { id: input.targetId },
      select: { id: true, postId: true },
    });
    return { found: !!m, postId: m?.postId };
  }
  if (input.targetType === "reel") {
    const r = await prisma.reel.findUnique({ where: { id: input.targetId }, select: { id: true } });
    return { found: !!r };
  }
  if (input.targetType === "audio_track") {
    const a = await prisma.audioTrack.findUnique({ where: { id: input.targetId }, select: { id: true } });
    return { found: !!a };
  }
  if (input.targetType === "story") {
    const s = await prisma.story.findUnique({ where: { id: input.targetId }, select: { id: true } });
    return { found: !!s };
  }
  if (input.targetType === "message") {
    const msg = await prisma.message.findUnique({ where: { id: input.targetId }, select: { id: true } });
    return { found: !!msg };
  }
  if (input.targetType === "group") {
    const g = await prisma.group.findUnique({ where: { id: input.targetId }, select: { id: true } });
    return { found: !!g };
  }
  if (input.targetType === "live_stream") {
    const l = await prisma.liveStream.findUnique({ where: { id: input.targetId }, select: { id: true } });
    return { found: !!l };
  }
  return { found: false };
}

async function getAutoHideThreshold(): Promise<number> {
  const setting = await prisma.systemSetting.findUnique({
    where: { key: "moderation.autoHideThreshold" },
    select: { value: true },
  });
  const n = Number(setting?.value);
  return Number.isFinite(n) && n >= 1 ? n : 5;
}

async function autoHideTargetIfThresholdReached(
  targetType: string,
  targetId: string,
): Promise<boolean> {
  const threshold = await getAutoHideThreshold();
  const distinctReporters = await prisma.report.findMany({
    where: { targetType, targetId, status: { in: ["pending", "reviewed", "escalated"] } },
    distinct: ["reporterId"],
    select: { reporterId: true },
  });
  if (distinctReporters.length < threshold) return false;

  if (targetType === "post") {
    await prisma.post.update({ where: { id: targetId }, data: { isHidden: true } });
    return true;
  }
  if (targetType === "reel") {
    await prisma.reel.update({ where: { id: targetId }, data: { isHidden: true } });
    return true;
  }
  if (targetType === "audio_track") {
    await prisma.audioTrack.update({ where: { id: targetId }, data: { isHidden: true } });
    return true;
  }
  if (targetType === "story") {
    await prisma.story.update({ where: { id: targetId }, data: { isHidden: true } });
    return true;
  }
  return false;
}

export async function createReport(
  reporterId: string,
  input: CreateReportInput,
): Promise<CreateReportResult> {
  const target = await targetExists(input);
  if (!target.found) return { ok: false, reason: "target_not_found" };

  const existing = await prisma.report.findUnique({
    where: {
      reporterId_targetType_targetId_reason: {
        reporterId,
        targetType: input.targetType,
        targetId: input.targetId,
        reason: input.reason,
      },
    },
    select: { id: true },
  });
  if (existing) return { ok: false, reason: "duplicate" };

  const report = await prisma.report.create({
    data: {
      reporterId,
      targetType: input.targetType,
      targetId: input.targetId,
      reason: input.reason,
      details: input.details ?? null,
      postId: target.postId ?? null,
      commentId: target.commentId ?? null,
    },
    select: { id: true },
  });

  const autoHidden = await autoHideTargetIfThresholdReached(input.targetType, input.targetId);
  return { ok: true, id: report.id, autoHidden };
}

export async function listMyReports(
  reporterId: string,
  cursor: string | undefined,
  limit: number,
): Promise<{ items: unknown[]; nextCursor: string | null }> {
  const rows = await prisma.report.findMany({
    where: { reporterId },
    select: reportListItemSelect,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? page[page.length - 1].id : null;
  return { items: page, nextCursor };
}

export async function appealReport(reportId: string, userId: string, reason: string) {
  const report = await prisma.report.findUnique({
    where: { id: reportId },
    select: { id: true, targetType: true, targetId: true, status: true, appealedAt: true },
  });
  if (!report) return { ok: false as const, reason: "not_found" as const };
  if (report.appealedAt) return { ok: false as const, reason: "already_appealed" as const };

  // Verify user owns target
  let ownerId: string | null = null;
  if (report.targetType === "profile") ownerId = report.targetId;
  else if (report.targetType === "post") {
    ownerId = (await prisma.post.findUnique({ where: { id: report.targetId }, select: { authorId: true } }))?.authorId ?? null;
  } else if (report.targetType === "reel") {
    ownerId = (await prisma.reel.findUnique({ where: { id: report.targetId }, select: { creatorId: true } }))?.creatorId ?? null;
  } else if (report.targetType === "audio_track") {
    ownerId = (await prisma.audioTrack.findUnique({ where: { id: report.targetId }, select: { artistId: true } }))?.artistId ?? null;
  }

  if (ownerId && ownerId !== userId) {
    return { ok: false as const, reason: "forbidden" as const };
  }

  const updated = await prisma.report.update({
    where: { id: reportId },
    data: { appealedAt: new Date(), appealReason: reason, appealStatus: "pending" },
  });
  return { ok: true as const, report: updated };
}
