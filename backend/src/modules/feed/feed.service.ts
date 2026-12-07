import { prisma } from "../../db/prisma.ts";
import { feedItemSelect } from "./feed.schema.ts";

export type FeedResult =
  | { ok: true; items: unknown[]; nextCursor: string | null }
  | { ok: false; reason: "unauthorized" };

export async function getFeed(
  viewerId: string,
  cursor: string | undefined,
  limit: number,
): Promise<FeedResult> {
  if (!viewerId) return { ok: false, reason: "unauthorized" };

  const followed = await prisma.follow.findMany({
    where: { followerId: viewerId, status: "accepted" },
    select: { followingId: true },
  });
  const authorIds = followed.map((f) => f.followingId);
  authorIds.push(viewerId);

  const where = {
    deletedAt: null,
    groupId: null,
    authorId: { in: authorIds },
    author: {
      status: "ACTIVE" as const,
      blockers: { none: { blockedId: viewerId } },
      blockedBy: { none: { blockerId: viewerId } },
    },
    OR: [
      { isHidden: false, visibility: "PUBLIC" as const },
      { authorId: viewerId },
      {
        isHidden: false,
        visibility: "FOLLOWERS" as const,
        author: { followers: { some: { followerId: viewerId, status: "accepted" } } },
      },
    ],
  };

  const rows = await prisma.post.findMany({
    where,
    select: {
      ...feedItemSelect,
      likes: { where: { userId: viewerId }, select: { id: true } },
      bookmarks: { where: { userId: viewerId }, select: { userId: true } },
      _count: { select: { likes: true, comments: true, shares: true, bookmarks: true } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? page[page.length - 1].id : null;

  const items = page.map((p) => {
    const { likes, bookmarks, _count, ...rest } = p;
    return {
      ...rest,
      edited: p.updatedAt.getTime() > p.createdAt.getTime(),
      likeCount: _count.likes,
      commentCount: _count.comments,
      shareCount: _count.shares,
      bookmarkCount: _count.bookmarks,
      likedByMe: likes.length > 0,
      bookmarkedByMe: bookmarks.length > 0,
    };
  });

  return { ok: true, items, nextCursor };
}
