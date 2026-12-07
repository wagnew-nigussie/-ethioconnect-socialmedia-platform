import { prisma } from "../../db/prisma.ts";
import { getIo } from "../../sockets/socket.server.ts";

export type NotificationCategory =
  | "likes"
  | "comments"
  | "follows"
  | "mentions"
  | "messages"
  | "groups";

const TYPE_TO_PREF: Record<string, NotificationCategory | null> = {
  POST_LIKE: "likes",
  REEL_LIKE: "likes",
  AUDIO_LIKE: "likes",
  POST_COMMENT: "comments",
  COMMENT_REPLY: "comments",
  REEL_COMMENT: "comments",
  AUDIO_COMMENT: "comments",
  POST_SHARE: "likes",
  MENTION: "mentions",
  NEW_FOLLOWER: "follows",
  FOLLOW_REQUEST: "follows",
  FOLLOW_APPROVED: "follows",
  NEW_MESSAGE: "messages",
  GROUP_INVITE: "groups",
  GROUP_JOIN_REQUEST: "groups",
  GROUP_APPROVED: "groups",
  MODERATION_ACTION: null,
  SYSTEM_ANNOUNCEMENT: null,
};

export async function createNotification(input: {
  recipientId: string;
  actorId?: string | null;
  type: string;
  entityType?: string;
  entityId?: string;
  title?: string;
  body?: string;
}) {
  if (input.actorId && input.actorId === input.recipientId) {
    return null;
  }

  if (input.actorId) {
    const blocked = await prisma.block.findFirst({
      where: {
        OR: [
          { blockerId: input.recipientId, blockedId: input.actorId },
          { blockerId: input.actorId, blockedId: input.recipientId },
        ],
      },
      select: { id: true },
    });
    if (blocked) return null;
  }

  const prefKey = TYPE_TO_PREF[input.type] ?? null;
  if (prefKey) {
    const prefs = await prisma.notificationPreference.findUnique({
      where: { userId: input.recipientId },
    });
    if (prefs && prefs[prefKey] === false) {
      return null;
    }
  }

  const notif = await prisma.notification.create({
    data: {
      recipientId: input.recipientId,
      actorId: input.actorId ?? null,
      type: input.type,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      title: input.title ?? null,
      body: input.body ?? null,
    },
    include: {
      actor: {
        select: {
          id: true,
          username: true,
          displayName: true,
          fullName: true,
          profilePhotoUrl: true,
        },
      },
    },
  });

  getIo()?.to(`user:${input.recipientId}`).emit("notification:new", notif);
  return notif;
}

export async function listNotifications(
  userId: string,
  cursor: string | undefined,
  limit: number,
  filter?: string,
) {
  const cutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const where: Record<string, unknown> = {
    recipientId: userId,
    createdAt: { gte: cutoff },
  };
  if (filter === "mentions") where.type = "MENTION";
  else if (filter === "follows") where.type = { in: ["NEW_FOLLOWER", "FOLLOW_REQUEST", "FOLLOW_APPROVED"] };
  else if (filter === "messages") where.type = "NEW_MESSAGE";
  else if (filter === "moderation") where.type = "MODERATION_ACTION";

  const [rows, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      include: {
        actor: {
          select: {
            id: true,
            username: true,
            displayName: true,
            fullName: true,
            profilePhotoUrl: true,
          },
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    }),
    prisma.notification.count({
      where: { recipientId: userId, readAt: null, createdAt: { gte: cutoff } },
    }),
  ]);

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? page[page.length - 1].id : null;

  return { items: page, nextCursor, unreadCount };
}

export async function markNotificationRead(userId: string, id: string) {
  const existing = await prisma.notification.findUnique({
    where: { id },
    select: { id: true, recipientId: true, readAt: true },
  });
  if (!existing || existing.recipientId !== userId) return null;
  if (existing.readAt) return existing;
  return prisma.notification.update({
    where: { id },
    data: { readAt: new Date() },
  });
}

export async function markAllNotificationsRead(userId: string) {
  const res = await prisma.notification.updateMany({
    where: { recipientId: userId, readAt: null },
    data: { readAt: new Date() },
  });
  return res.count;
}

export async function getNotificationPreferences(userId: string) {
  return prisma.notificationPreference.upsert({
    where: { userId },
    update: {},
    create: { userId },
  });
}

export async function updateNotificationPreferences(
  userId: string,
  input: Partial<Record<NotificationCategory | "emailNotifications", boolean>>,
) {
  return prisma.notificationPreference.upsert({
    where: { userId },
    update: input,
    create: { userId, ...input },
  });
}
