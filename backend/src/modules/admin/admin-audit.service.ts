import { prisma } from "../../db/prisma.ts";

export interface ListAuditLogsQuery {
  page: number;
  limit: number;
  action?: string;
  userId?: string;
}

export async function listAuditLogs(query: ListAuditLogsQuery) {
  const where: { action?: string; userId?: string } = {};
  if (query.action) where.action = query.action;
  if (query.userId) where.userId = query.userId;

  const skip = (query.page - 1) * query.limit;

  const [items, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: query.limit,
      include: {
        user: {
          select: { id: true, username: true, role: true },
        },
      },
    }),
    prisma.auditLog.count({ where }),
  ]);

  return {
    items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}
