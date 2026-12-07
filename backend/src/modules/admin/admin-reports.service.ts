import { prisma } from "../../db/prisma.ts";

export type ReportFilter = {
  status?: "pending" | "reviewed" | "actioned" | "dismissed" | "escalated";
  targetType?: string;
  olderThan24h?: boolean;
  assignedModeratorId?: string;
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
  priority: true,
  assignedModeratorId: true,
  notes: true,
  reviewedAt: true,
  reviewedById: true,
  appealedAt: true,
  appealReason: true,
  appealStatus: true,
  createdAt: true,
  reporter: {
    select: { id: true, username: true, displayName: true },
  },
  assignedModerator: {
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
  if (filter.assignedModeratorId) where.assignedModeratorId = filter.assignedModeratorId;
  if (filter.olderThan24h) {
    where.createdAt = { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) };
  }

  const rows = await prisma.report.findMany({
    where,
    select: adminReportSelect,
    orderBy: [{ priority: "desc" }, { createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? page[page.length - 1].id : null;
  const now = Date.now();

  const items = await Promise.all(
    page.map(async (r) => {
      const previousActions = await prisma.moderationAction.findMany({
        where: { targetType: r.targetType, targetId: r.targetId },
        orderBy: { createdAt: "desc" },
        take: 10,
        include: {
          moderator: { select: { id: true, username: true } },
        },
      });

      // FR-MSG-014: moderators see only the reported message + up to 5 preceding messages
      let messageContext: unknown[] | undefined;
      if (r.targetType === "message") {
        const reportedMsg = await prisma.message.findUnique({
          where: { id: r.targetId },
          select: {
            id: true,
            conversationId: true,
            senderId: true,
            body: true,
            createdAt: true,
            sender: { select: { id: true, username: true, displayName: true } },
          },
        });
        if (reportedMsg) {
          const preceding = await prisma.message.findMany({
            where: {
              conversationId: reportedMsg.conversationId,
              createdAt: { lt: reportedMsg.createdAt },
            },
            select: {
              id: true,
              senderId: true,
              body: true,
              createdAt: true,
              sender: { select: { id: true, username: true, displayName: true } },
            },
            orderBy: { createdAt: "desc" },
            take: 5,
          });
          messageContext = [...preceding.reverse(), reportedMsg];
        }
      }

      return {
        ...r,
        isOverdue24h:
          (r.status === "pending" || r.status === "escalated") &&
          now - r.createdAt.getTime() > 24 * 60 * 60 * 1000,
        previousActions,
        ...(messageContext ? { messageContext } : {}),
      };
    }),
  );

  return { ok: true, items, nextCursor };
}
