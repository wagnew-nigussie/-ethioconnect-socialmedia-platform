import { prisma } from "../../db/prisma.ts";
import { loadPostForViewer, type ViewerId } from "./visibility.ts";
import { createNotification } from "../notifications/notifications.service.ts";

export type LikeResult =
  | { ok: true; liked: boolean; likeCount: number }
  | { ok: false; reason: "not_found" };

export async function likePost(postId: string, viewerId: ViewerId): Promise<LikeResult> {
  if (!viewerId) return { ok: false, reason: "not_found" };
  const post = await loadPostForViewer(postId, viewerId);
  if (!post) return { ok: false, reason: "not_found" };

  const existing = await prisma.like.findUnique({
    where: { userId_postId: { userId: viewerId, postId } },
    select: { id: true },
  });

  if (!existing) {
    await prisma.like.create({
      data: { userId: viewerId, postId },
    });
    await createNotification({
      recipientId: post.authorId,
      actorId: viewerId,
      type: "POST_LIKE",
      entityType: "post",
      entityId: postId,
    });
  }

  const likeCount = await prisma.like.count({ where: { postId } });
  return { ok: true, liked: true, likeCount };
}

export async function unlikePost(postId: string, viewerId: ViewerId): Promise<LikeResult> {
  if (!viewerId) return { ok: false, reason: "not_found" };
  const post = await loadPostForViewer(postId, viewerId);
  if (!post) return { ok: false, reason: "not_found" };

  await prisma.like.deleteMany({ where: { userId: viewerId, postId } });

  const likeCount = await prisma.like.count({ where: { postId } });
  return { ok: true, liked: false, likeCount };
}
