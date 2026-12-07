import { prisma } from "../../db/prisma.ts";
import { publicProfileSelect, type UpdateProfileInput } from "./users.schema.ts";

export async function getPublicProfile(username: string, viewerId?: string | null) {
  const user = await prisma.user.findUnique({
    where: { username },
    select: {
      ...publicProfileSelect,
      status: true,
      deletedAt: true,
    },
  });
  if (!user || user.deletedAt || user.status === "SUSPENDED" || user.status === "DEACTIVATED") {
    return null;
  }

  if (viewerId && viewerId !== user.id) {
    const blocked = await prisma.block.findFirst({
      where: {
        OR: [
          { blockerId: user.id, blockedId: viewerId },
          { blockerId: viewerId, blockedId: user.id },
        ],
      },
      select: { id: true },
    });
    if (blocked) {
      return null;
    }
  }

  const [followersCount, followingCount, postsCount, followRecord] = await Promise.all([
    prisma.follow.count({ where: { followingId: user.id, status: "accepted" } }),
    prisma.follow.count({ where: { followerId: user.id, status: "accepted" } }),
    prisma.post.count({ where: { authorId: user.id, deletedAt: null, isHidden: false, groupId: null } }),
    viewerId && viewerId !== user.id
      ? prisma.follow.findUnique({
          where: { followerId_followingId: { followerId: viewerId, followingId: user.id } },
          select: { status: true },
        })
      : Promise.resolve(null),
  ]);

  const canViewPosts =
    !user.isPrivate ||
    viewerId === user.id ||
    followRecord?.status === "accepted";

  const posts = canViewPosts
    ? await prisma.post.findMany({
        where: {
          authorId: user.id,
          deletedAt: null,
          groupId: null,
          ...(viewerId === user.id ? {} : { isHidden: false }),
          OR: [
            { visibility: "PUBLIC" },
            ...(viewerId === user.id ? [{ visibility: "FOLLOWERS" as const }, { visibility: "PRIVATE" as const }] : []),
            ...(followRecord?.status === "accepted" ? [{ visibility: "FOLLOWERS" as const }] : []),
          ],
        },
        select: {
          id: true,
          authorId: true,
          text: true,
          visibility: true,
          hashtags: true,
          isHidden: true,
          createdAt: true,
          updatedAt: true,
          author: {
            select: {
              id: true,
              username: true,
              displayName: true,
              fullName: true,
              profilePhotoUrl: true,
            },
          },
          media: {
            select: { id: true, url: true, kind: true, width: true, height: true, order: true },
            orderBy: { order: "asc" },
          },
          _count: { select: { likes: true, comments: true, shares: true, bookmarks: true } },
          ...(viewerId
            ? {
                likes: { where: { userId: viewerId }, select: { id: true } },
                bookmarks: { where: { userId: viewerId }, select: { userId: true } },
              }
            : {}),
        },
        orderBy: { createdAt: "desc" },
        take: 30,
      })
    : [];

  const formattedPosts = posts.map((p) => {
    const anyP = p as typeof p & { likes?: unknown[]; bookmarks?: unknown[] };
    return {
      id: p.id,
      authorId: p.authorId,
      text: p.text,
      visibility: p.visibility,
      hashtags: p.hashtags,
      isHidden: p.isHidden,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
      edited: p.updatedAt.getTime() > p.createdAt.getTime(),
      author: p.author,
      media: p.media,
      likeCount: p._count.likes,
      commentCount: p._count.comments,
      shareCount: p._count.shares,
      bookmarkCount: p._count.bookmarks,
      likedByMe: Array.isArray(anyP.likes) ? anyP.likes.length > 0 : false,
      bookmarkedByMe: Array.isArray(anyP.bookmarks) ? anyP.bookmarks.length > 0 : false,
    };
  });

  const { status: _s, deletedAt: _d, ...safe } = user;
  return {
    ...safe,
    followersCount,
    followingCount,
    postsCount,
    followStatus: followRecord?.status ?? "none",
    canViewPosts,
    posts: formattedPosts,
  };
}

export async function updateOwnProfile(userId: string, input: UpdateProfileInput) {
  const data: Record<string, unknown> = {};
  if (input.displayName !== undefined) data.displayName = input.displayName || null;
  if (input.bio !== undefined) data.bio = input.bio || null;
  if (input.location !== undefined) data.location = input.location || null;
  if (input.website !== undefined) data.website = input.website === "" ? null : input.website;
  if (input.language !== undefined) data.language = input.language;
  if (input.isPrivate !== undefined) data.isPrivate = input.isPrivate;
  if (input.isCreator !== undefined) data.isCreator = input.isCreator;
  if (input.defaultPostVisibility !== undefined) data.defaultPostVisibility = input.defaultPostVisibility;
  if (input.messagePrivacy !== undefined) data.messagePrivacy = input.messagePrivacy;
  if (input.showOnlineStatus !== undefined) data.showOnlineStatus = input.showOnlineStatus;
  if (input.dataSaver !== undefined) data.dataSaver = input.dataSaver;
  if (input.ethiopianCalendar !== undefined) data.ethiopianCalendar = input.ethiopianCalendar;

  if (Object.keys(data).length === 0) {
    return prisma.user.findUnique({
      where: { id: userId },
      select: publicProfileSelect,
    });
  }

  return prisma.user.update({
    where: { id: userId },
    data,
    select: publicProfileSelect,
  });
}
