import { prisma } from "../../db/prisma.ts";
import { loadPostForViewer, type ViewerId } from "./visibility.ts";

export type LikeResult =
  | { ok: true; liked: boolean; likeCount: number }
  | { ok: false; reason: "not_found" };

export async function likePost(postId: string, viewerId: ViewerId): Promise<LikeResult> {
  if (!viewerId) return { ok: false, reason: "not_found" };
  const post = await loadPostForViewer(postId, viewerId);
  if (!post) return { ok: false, reason: "not_found" };

  await prisma.like.upsert({
    where: { userId_postId: { userId: viewerId, postId } },
    update: {},
    create: { userId: viewerId, postId },
  });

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