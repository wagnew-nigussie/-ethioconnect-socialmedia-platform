import { prisma } from "../../db/prisma.ts";
import { audit } from "../auth/audit.ts";
import { createNotification } from "../notifications/notifications.service.ts";

export type SuspensionDuration = 1 | 7 | 30 | "permanent";

export type SuspendUserResult =
  | { ok: true; user: { id: string; username: string; status: string; suspendedUntil: string | null; revokedSessions: number } }
  | { ok: false; reason: "not_found" | "cannot_suspend_self" | "invalid_reason" };

export type ReinstateUserResult =
  | { ok: true; user: { id: string; username: string; status: string } }
  | { ok: false; reason: "not_found" };

export async function suspendUser(
  targetUserId: string,
  actorId: string,
  input: { duration: SuspensionDuration; reason: string },
  meta: { ipAddress?: string; userAgent?: string } = {},
): Promise<SuspendUserResult> {
  const trimmedReason = input.reason.trim();
  if (!trimmedReason) return { ok: false, reason: "invalid_reason" };
  if (targetUserId === actorId) return { ok: false, reason: "cannot_suspend_self" };
  const existing = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { id: true, username: true, status: true },
  });
  if (!existing) return { ok: false, reason: "not_found" };

  const suspendedUntilDate =
    input.duration === "permanent" ? null : new Date(Date.now() + input.duration * 86400000);
  const now = new Date();
  const [updatedUser, revokedResult] = await prisma.$transaction([
    prisma.user.update({
      where: { id: targetUserId },
      data: { status: "SUSPENDED", suspendedUntil: suspendedUntilDate },
      select: { id: true, username: true, status: true },
    }),
    prisma.session.updateMany({
      where: { userId: targetUserId, revokedAt: null },
      data: { revokedAt: now },
    }),
  ]);

  await audit({
    userId: actorId,
    action: "user.suspended",
    metadata: {
      targetUserId,
      targetUsername: existing.username,
      previousStatus: existing.status,
      duration: input.duration,
      suspendedUntil: suspendedUntilDate ? suspendedUntilDate.toISOString() : null,
      reason: trimmedReason,
      revokedSessions: revokedResult.count,
    },
    ...meta,
  });

  return {
    ok: true,
    user: {
      id: updatedUser.id,
      username: updatedUser.username,
      status: updatedUser.status,
      suspendedUntil: suspendedUntilDate ? suspendedUntilDate.toISOString() : null,
      revokedSessions: revokedResult.count,
    },
  };
}

export async function reinstateUser(
  targetUserId: string,
  actorId: string,
  reason = "Reinstated by administrator",
  meta: { ipAddress?: string; userAgent?: string } = {},
): Promise<ReinstateUserResult> {
  const existing = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { id: true, username: true, status: true },
  });
  if (!existing) return { ok: false, reason: "not_found" };

  const updatedUser = await prisma.user.update({
    where: { id: targetUserId },
    data: { status: "ACTIVE", suspendedUntil: null },
    select: { id: true, username: true, status: true },
  });

  await createNotification({
    recipientId: targetUserId,
    actorId,
    type: "MODERATION_ACTION",
    entityType: "user",
    entityId: targetUserId,
    title: "Account reinstated",
    body: reason.trim() || "Reinstated by administrator",
  });

  await audit({
    userId: actorId,
    action: "user.reinstated",
    metadata: {
      targetUserId,
      targetUsername: existing.username,
      previousStatus: existing.status,
      reason: reason.trim() || "Reinstated by administrator",
    },
    ...meta,
  });

  return { ok: true, user: { id: updatedUser.id, username: updatedUser.username, status: updatedUser.status } };
}
