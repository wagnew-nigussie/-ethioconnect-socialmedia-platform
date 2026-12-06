import { prisma } from "../../db/prisma.ts";
import { reportListItemSelect, type CreateReportInput } from "./reports.schema.ts";

export type CreateReportResult =
  | { ok: true; id: string }
  | { ok: false; reason: "target_not_found" | "duplicate" };

async function targetExists(input: CreateReportInput): Promise<{ found: boolean; postId?: string; commentId?: string }> {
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
    const m = await prisma.postMedia.findUnique({ where: { id: input.targetId }, select: { id: true, postId: true } });
    return { found: !!m, postId: m?.postId };
  }
  return { found: false };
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
  return { ok: true, id: report.id };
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