import { prisma } from "../../db/prisma.ts";

export type ViewerId = string | null;

export async function canViewUserProfileLists(
  viewerId: ViewerId,
  targetUsername: string,
): Promise<{ visible: boolean; targetId: string | null }> {
  const target = await prisma.user.findUnique({
    where: { username: targetUsername },
    select: { id: true, isPrivate: true, status: true },
  });
  if (!target) return { visible: false, targetId: null };
  if (target.status !== "ACTIVE" && target.status !== "DEACTIVATED") {
    return { visible: false, targetId: target.id };
  }
  if (!target.isPrivate) return { visible: true, targetId: target.id };
  if (!viewerId) return { visible: false, targetId: target.id };
  if (viewerId === target.id) return { visible: true, targetId: target.id };

  const follow = await prisma.follow.findUnique({
    where: { followerId_followingId: { followerId: viewerId, followingId: target.id } },
    select: { status: true },
  });
  return { visible: !!follow && follow.status === "accepted", targetId: target.id };
}