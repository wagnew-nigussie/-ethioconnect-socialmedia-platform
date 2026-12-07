import { prisma } from "../../db/prisma.ts";

export type ReportFilter = {
  status?: "pending" | "reviewed" | "actioned" | "dismissed";
  targetType?: "post" | "comment" | "profile" | "message" | "media";
};

export type AdminReportsResult = {
  ok: true;
  items: unknown[];
  nextCursor: string | null;
};

export const adminReportSelect = {
  id: true,
  reporterId: true,
  targetType: true,
  targetId: true,
  reason: true,
  details: true,
  status: true,
  createdAt: true,
  reporter: {
    select: { id: true, username: true, displayName: true },
  },
} as const;

export async function listAdminReports(
  filter: ReportFilter,
  cursor: string | undefined,
  limit: number,
): Promise<AdminReportsResult> {
  const where: Record<string, unknown> = {};
  if (filter.status) where.status = filter.status;
  if (filter.targetType) where.targetType = filter.targetType;

  const rows = await prisma.report.findMany({
    where,
    select: adminReportSelect,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? page[page.length - 1].id : null;
  return { ok: true, items: page, nextCursor };
}