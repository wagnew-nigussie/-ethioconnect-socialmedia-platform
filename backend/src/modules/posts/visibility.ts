import { prisma } from "../../db/prisma.ts";

export type ViewerId = string | null;

export async function isBlockedBetween(a: string, b: string): Promise<boolean> {
  const block = await prisma.block.findFirst({
    where: {
      OR: [
        { blockerId: a, blockedId: b },
        { blockerId: b, blockedId: a },
      ],
    },
    select: { id: true },
  });
  return !!block;
}

export async function canViewPost(
  viewerId: ViewerId,
  post: {
    id: string;
    authorId: string;
    visibility: "PUBLIC" | "FOLLOWERS" | "PRIVATE";
    deletedAt: Date | null;
    isHidden: boolean;
  },
  viewerRole?: string | null,
): Promise<boolean> {
  if (post.deletedAt) return false;
  if (post.isHidden) {
    if (post.authorId === viewerId) return true;
    if (viewerRole === "PLATFORM_ADMIN" || viewerRole === "MODERATOR") return true;
    return false;
  }
  if (viewerId && post.authorId !== viewerId) {
    if (await isBlockedBetween(viewerId, post.authorId)) return false;
  }
  if (post.visibility === "PUBLIC") return true;
  if (!viewerId) return false;
  if (post.authorId === viewerId) return true;

  if (post.visibility === "FOLLOWERS") {
    const follow = await prisma.follow.findUnique({
      where: { followerId_followingId: { followerId: viewerId, followingId: post.authorId } },
      select: { status: true },
    });
    return !!follow && follow.status === "accepted";
  }

  return false;
}

export async function loadPostForViewer(postId: string, viewerId: ViewerId, viewerRole?: string | null) {
  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { id: true, authorId: true, visibility: true, deletedAt: true, isHidden: true },
  });
  if (!post) return null;
  if (!(await canViewPost(viewerId, post, viewerRole))) return null;
  return post;
}