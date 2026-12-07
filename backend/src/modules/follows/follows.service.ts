import { prisma } from "../../db/prisma.ts";
import { followPublicSelect } from "./follows.schema.ts";
import { createNotification } from "../notifications/notifications.service.ts";

export type FollowResult =
  | { ok: true; status: "accepted" | "pending" }
  | { ok: false; reason: "self" | "not_found" | "blocked" | "already_following" };

export async function followUser(
  followerId: string,
  targetUsername: string,
): Promise<FollowResult> {
  const target = await prisma.user.findUnique({
    where: { username: targetUsername },
    select: { id: true, isPrivate: true },
  });
  if (!target) return { ok: false, reason: "not_found" };
  if (target.id === followerId) return { ok: false, reason: "self" };

  const block = await prisma.block.findFirst({
    where: {
      OR: [
        { blockerId: followerId, blockedId: target.id },
        { blockerId: target.id, blockedId: followerId },
      ],
    },
    select: { id: true },
  });
  if (block) return { ok: false, reason: "blocked" };

  const existing = await prisma.follow.findUnique({
    where: { followerId_followingId: { followerId, followingId: target.id } },
    select: { id: true, status: true },
  });
  if (existing) {
    return { ok: true, status: existing.status as "accepted" | "pending" };
  }

  const status = target.isPrivate ? "pending" : "accepted";
  await prisma.follow.create({
    data: { followerId, followingId: target.id, status },
  });

  await createNotification({
    recipientId: target.id,
    actorId: followerId,
    type: status === "pending" ? "FOLLOW_REQUEST" : "NEW_FOLLOWER",
    entityType: "user",
    entityId: followerId,
  });

  return { ok: true, status };
}

export async function unfollowUser(
  followerId: string,
  targetUsername: string,
): Promise<{ ok: true; removed: boolean } | { ok: false; reason: "not_found" }> {
  const target = await prisma.user.findUnique({
    where: { username: targetUsername },
    select: { id: true },
  });
  if (!target) return { ok: false, reason: "not_found" };
  const result = await prisma.follow.deleteMany({
    where: { followerId, followingId: target.id },
  });
  return { ok: true, removed: result.count > 0 };
}

export async function listIncomingRequests(userId: string) {
  return prisma.follow.findMany({
    where: { followingId: userId, status: "pending" },
    select: followPublicSelect,
    orderBy: { createdAt: "desc" },
  });
}

export type ApproveResult =
  | { ok: true }
  | { ok: false; reason: "not_found" };

export async function approveRequest(userId: string, requesterUsername: string): Promise<ApproveResult> {
  const requester = await prisma.user.findUnique({
    where: { username: requesterUsername },
    select: { id: true },
  });
  if (!requester) return { ok: false, reason: "not_found" };
  const result = await prisma.follow.updateMany({
    where: { followerId: requester.id, followingId: userId, status: "pending" },
    data: { status: "accepted" },
  });
  if (result.count === 0) return { ok: false, reason: "not_found" };

  await createNotification({
    recipientId: requester.id,
    actorId: userId,
    type: "FOLLOW_APPROVED",
    entityType: "user",
    entityId: userId,
  });

  return { ok: true };
}

export async function declineRequest(
  userId: string,
  requesterUsername: string,
): Promise<{ ok: true; removed: boolean } | { ok: false; reason: "not_found" }> {
  const requester = await prisma.user.findUnique({
    where: { username: requesterUsername },
    select: { id: true },
  });
  if (!requester) return { ok: false, reason: "not_found" };
  const result = await prisma.follow.deleteMany({
    where: { followerId: requester.id, followingId: userId, status: "pending" },
  });
  return { ok: true, removed: result.count > 0 };
}
