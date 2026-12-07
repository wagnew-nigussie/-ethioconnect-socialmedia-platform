import { prisma } from "../../db/prisma.ts";
import { audit } from "../auth/audit.ts";

export type ReportStatus = "reviewed" | "actioned" | "dismissed";

export type ActionReportResult =
  | { ok: true; report: unknown }
  | { ok: false; reason: "not_found" };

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

export async function actionReport(
  reportId: string,
  moderatorId: string,
  status: ReportStatus,
  notes?: string,
  meta: { ipAddress?: string; userAgent?: string } = {},
): Promise<ActionReportResult> {
  const existing = await prisma.report.findUnique({
    where: { id: reportId },
    select: { id: true, status: true },
  });
  if (!existing) return { ok: false, reason: "not_found" };

  const report = await prisma.report.update({
    where: { id: reportId },
    data: {
      status,
      notes: notes ?? null,
      reviewedAt: new Date(),
      reviewedById: moderatorId,
    },
    select: reportActionSelect,
  });

  await audit({
    userId: moderatorId,
    action: "report.status_changed",
    metadata: {
      reportId,
      from: existing.status,
      to: status,
      notes: notes ?? null,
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