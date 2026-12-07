import { prisma } from "../../db/prisma.ts";
import { audit } from "./audit.ts";

export async function getMe(userId: string) {
  const [user, unreadNotifications, unreadMessages, flags] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        email: true,
        fullName: true,
        displayName: true,
        bio: true,
        location: true,
        website: true,
        language: true,
        profilePhotoUrl: true,
        coverPhotoUrl: true,
        role: true,
        status: true,
        isCreator: true,
        isPrivate: true,
        defaultPostVisibility: true,
        messagePrivacy: true,
        showOnlineStatus: true,
        dataSaver: true,
        ethiopianCalendar: true,
        termsVersion: true,
        termsAcceptedAt: true,
        createdAt: true,
      },
    }),
    prisma.notification.count({
      where: { recipientId: userId, readAt: null },
    }),
    prisma.conversationParticipant.count({
      where: {
        userId,
        leftAt: null,
        conversation: {
          messages: {
            some: {
              senderId: { not: userId },
              deletedForAllAt: null,
              reads: { none: { userId } },
            },
          },
        },
      },
    }),
    prisma.featureFlag.findMany({
      select: { key: true, isEnabled: true },
    }),
  ]);

  if (!user) return null;

  const featureFlags: Record<string, boolean> = {};
  for (const f of flags) {
    featureFlags[f.key] = f.isEnabled;
  }

  return {
    user,
    unreadNotifications,
    unreadMessages,
    featureFlags,
  };
}

export async function listActiveSessions(userId: string) {
  return prisma.session.findMany({
    where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
    select: {
      id: true,
      userAgent: true,
      ipAddress: true,
      createdAt: true,
      lastUsedAt: true,
      expiresAt: true,
    },
    orderBy: { lastUsedAt: "desc" },
  });
}

export async function revokeSessionById(userId: string, sessionId: string) {
  const session = await prisma.session.findUnique({
    where: { id: sessionId },
    select: { id: true, userId: true, revokedAt: true },
  });
  if (!session || session.userId !== userId) return false;
  if (!session.revokedAt) {
    await prisma.session.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });
    await audit({ userId, action: "session.revoked", metadata: { sessionId } });
  }
  return true;
}

export async function deactivateAccount(
  userId: string,
  meta: { ipAddress?: string; userAgent?: string } = {},
) {
  const now = new Date();
  await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: { status: "DEACTIVATED", deactivatedAt: now },
    }),
    prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: now },
    }),
  ]);
  await audit({ userId, action: "account.deactivated", ...meta });
}

export async function requestAccountDeletion(
  userId: string,
  meta: { ipAddress?: string; userAgent?: string } = {},
) {
  const now = new Date();
  await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: { status: "PENDING_DELETION", deletionRequestedAt: now },
    }),
    prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: now },
    }),
  ]);
  await audit({ userId, action: "account.deletion_requested", ...meta });
}

export async function createDataExport(userId: string) {
  const [profile, posts, comments, bookmarks, follows] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        username: true,
        fullName: true,
        displayName: true,
        bio: true,
        location: true,
        website: true,
        language: true,
        isPrivate: true,
        isCreator: true,
        createdAt: true,
      },
    }),
    prisma.post.findMany({
      where: { authorId: userId, deletedAt: null },
      select: { id: true, text: true, visibility: true, hashtags: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.comment.findMany({
      where: { authorId: userId, deletedAt: null },
      select: { id: true, postId: true, text: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.bookmark.findMany({
      where: { userId },
      select: { postId: true, createdAt: true },
    }),
    prisma.follow.findMany({
      where: { followerId: userId },
      select: { followingId: true, status: true, createdAt: true },
    }),
  ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    profile,
    posts,
    comments,
    bookmarks,
    following: follows,
  };

  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const record = await prisma.dataExportRequest.create({
    data: {
      userId,
      status: "READY",
      payload,
      expiresAt,
    },
    select: {
      id: true,
      status: true,
      expiresAt: true,
      createdAt: true,
    },
  });
  await audit({ userId, action: "account.data_export_requested", metadata: { exportId: record.id } });
  return record;
}

export async function listDataExports(userId: string) {
  return prisma.dataExportRequest.findMany({
    where: { userId },
    select: { id: true, status: true, expiresAt: true, createdAt: true },
    orderBy: { createdAt: "desc" },
    take: 10,
  });
}

export async function getDataExport(userId: string, exportId: string) {
  const row = await prisma.dataExportRequest.findUnique({
    where: { id: exportId },
  });
  if (!row || row.userId !== userId) return { ok: false as const, reason: "not_found" as const };
  if (row.expiresAt.getTime() < Date.now()) {
    return { ok: false as const, reason: "expired" as const };
  }
  return { ok: true as const, data: row.payload };
}
