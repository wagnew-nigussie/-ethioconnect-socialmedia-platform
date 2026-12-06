import { prisma } from "../../db/prisma.ts";

export type LikeResult =
  | { ok: true; liked: boolean; likeCount: number }
  | { ok: false; reason: "not_found" };

async function loadPost(postId: string) {
  return prisma.post.findUnique({
    where: { id: postId },
    select: { id: true, deletedAt: true },
  });
}

export async function likePost(postId: string, userId: string): Promise<LikeResult> {
  const post = await loadPost(postId);
  if (!post || post.deletedAt) return { ok: false, reason: "not_found" };

  await prisma.like.upsert({
    where: { userId_postId: { userId, postId } },
    update: {},
    create: { userId, postId },
  });

  const likeCount = await prisma.like.count({ where: { postId } });
  return { ok: true, liked: true, likeCount };
}

export async function unlikePost(postId: string, userId: string): Promise<LikeResult> {
  const post = await loadPost(postId);
  if (!post || post.deletedAt) return { ok: false, reason: "not_found" };

  await prisma.like.deleteMany({ where: { userId, postId } });

  const likeCount = await prisma.like.count({ where: { postId } });
  return { ok: true, liked: false, likeCount };
}