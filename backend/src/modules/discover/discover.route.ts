import { Router } from "express";
import { prisma } from "../../db/prisma.ts";
import { optionalAuth } from "../../middleware/optional-auth.ts";
import { matchesNormalizedQuery } from "../../shared/amharic.ts";

export const discoverRouter = Router();

discoverRouter.get("/explore", optionalAuth, async (req, res, next) => {
  try {
    const viewerId = req.user?.id ?? null;
    const cursor = typeof req.query.cursor === "string" ? req.query.cursor : undefined;
    const limit = Math.min(40, Math.max(1, Number(req.query.limit ?? 20) || 20));

    const rows = await prisma.post.findMany({
      where: {
        deletedAt: null,
        isHidden: false,
        visibility: "PUBLIC",
        groupId: null,
        author: {
          status: "ACTIVE",
          isPrivate: false,
          ...(viewerId
            ? {
                blockers: { none: { blockedId: viewerId } },
                blockedBy: { none: { blockerId: viewerId } },
              }
            : {}),
        },
      },
      include: {
        author: {
          select: { id: true, username: true, displayName: true, fullName: true, profilePhotoUrl: true },
        },
        media: { orderBy: { order: "asc" } },
        _count: { select: { likes: true, comments: true, shares: true, bookmarks: true } },
        ...(viewerId
          ? {
              likes: { where: { userId: viewerId }, select: { id: true } },
              bookmarks: { where: { userId: viewerId }, select: { userId: true } },
            }
          : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? page[page.length - 1].id : null;

    const items = page.map((p) => {
      const anyP = p as typeof p & { likes?: unknown[]; bookmarks?: unknown[] };
      return {
        ...p,
        edited: p.updatedAt.getTime() > p.createdAt.getTime(),
        likeCount: p._count.likes,
        commentCount: p._count.comments,
        shareCount: p._count.shares,
        bookmarkCount: p._count.bookmarks,
        likedByMe: Array.isArray(anyP.likes) ? anyP.likes.length > 0 : false,
        bookmarkedByMe: Array.isArray(anyP.bookmarks) ? anyP.bookmarks.length > 0 : false,
      };
    });

    return res.status(200).json({ items, nextCursor });
  } catch (err) {
    return next(err);
  }
});

discoverRouter.get("/trends", optionalAuth, async (_req, res, next) => {
  try {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recentPosts = await prisma.post.findMany({
      where: {
        deletedAt: null,
        isHidden: false,
        visibility: "PUBLIC",
        groupId: null,
        createdAt: { gte: since },
      },
      select: { authorId: true, hashtags: true },
    });

    const tagAuthors = new Map<string, Set<string>>();
    for (const p of recentPosts) {
      for (const tag of p.hashtags) {
        const clean = tag.toLowerCase();
        let set = tagAuthors.get(clean);
        if (!set) {
          set = new Set();
          tagAuthors.set(clean, set);
        }
        set.add(p.authorId);
      }
    }

    const trends = Array.from(tagAuthors.entries())
      .map(([tag, authors]) => ({ tag, authorCount: authors.size }))
      .sort((a, b) => b.authorCount - a.authorCount)
      .slice(0, 10);

    return res.status(200).json({ items: trends });
  } catch (err) {
    return next(err);
  }
});

discoverRouter.get("/creators", optionalAuth, async (req, res, next) => {
  try {
    const viewerId = req.user?.id ?? null;
    let viewerLang = "en";
    let followingIds: string[] = [];

    if (viewerId) {
      const [me, follows] = await Promise.all([
        prisma.user.findUnique({ where: { id: viewerId }, select: { language: true } }),
        prisma.follow.findMany({ where: { followerId: viewerId }, select: { followingId: true } }),
      ]);
      viewerLang = me?.language ?? "en";
      followingIds = follows.map((f) => f.followingId);
    }

    const candidates = await prisma.user.findMany({
      where: {
        status: "ACTIVE",
        deletedAt: null,
        ...(viewerId
          ? {
              id: { notIn: [viewerId, ...followingIds] },
              blockers: { none: { blockedId: viewerId } },
              blockedBy: { none: { blockerId: viewerId } },
            }
          : {}),
      },
      select: {
        id: true,
        username: true,
        fullName: true,
        displayName: true,
        bio: true,
        language: true,
        profilePhotoUrl: true,
        isCreator: true,
        _count: { select: { followers: true } },
      },
      orderBy: [{ isCreator: "desc" }, { followers: { _count: "desc" } }],
      take: 20,
    });

    const sorted = candidates
      .sort((a, b) => {
        const langScoreA = a.language === viewerLang ? 1 : 0;
        const langScoreB = b.language === viewerLang ? 1 : 0;
        if (langScoreA !== langScoreB) return langScoreB - langScoreA;
        return b._count.followers - a._count.followers;
      })
      .slice(0, 8)
      .map((c) => ({
        id: c.id,
        username: c.username,
        fullName: c.fullName,
        displayName: c.displayName,
        bio: c.bio,
        profilePhotoUrl: c.profilePhotoUrl,
        isCreator: c.isCreator,
        followerCount: c._count.followers,
      }));

    return res.status(200).json({ items: sorted });
  } catch (err) {
    return next(err);
  }
});

discoverRouter.get("/search", optionalAuth, async (req, res, next) => {
  try {
    const q = String(req.query.q ?? "").trim();
    const type = String(req.query.type ?? "all");
    const viewerId = req.user?.id ?? null;

    if (q.length < 2) {
      return res.status(400).json({
        error: { message: "Search query must be at least 2 characters", status: 400 },
      });
    }

    const blockFilter = viewerId
      ? {
          blockers: { none: { blockedId: viewerId } },
          blockedBy: { none: { blockerId: viewerId } },
        }
      : {};

    const [usersRaw, postsRaw, reelsRaw, groupsRaw, audioRaw] = await Promise.all([
      type === "all" || type === "users"
        ? prisma.user.findMany({
            where: {
              status: "ACTIVE",
              deletedAt: null,
              ...blockFilter,
            },
            select: {
              id: true,
              username: true,
              fullName: true,
              displayName: true,
              bio: true,
              profilePhotoUrl: true,
              isCreator: true,
              _count: { select: { followers: true } },
            },
            take: 100,
          })
        : Promise.resolve([]),

      type === "all" || type === "posts" || type === "hashtags"
        ? prisma.post.findMany({
            where: {
              deletedAt: null,
              isHidden: false,
              visibility: "PUBLIC",
              groupId: null,
              author: { status: "ACTIVE", isPrivate: false, ...blockFilter },
            },
            include: {
              author: { select: { id: true, username: true, displayName: true, profilePhotoUrl: true } },
              media: { orderBy: { order: "asc" } },
              _count: { select: { likes: true, comments: true, shares: true } },
            },
            orderBy: { createdAt: "desc" },
            take: 120,
          })
        : Promise.resolve([]),

      type === "all" || type === "reels"
        ? prisma.reel.findMany({
            where: {
              deletedAt: null,
              isHidden: false,
              visibility: "PUBLIC",
              creator: { status: "ACTIVE", ...blockFilter },
            },
            include: {
              creator: { select: { id: true, username: true, displayName: true, profilePhotoUrl: true } },
              _count: { select: { likes: true, comments: true } },
            },
            orderBy: { createdAt: "desc" },
            take: 60,
          })
        : Promise.resolve([]),

      type === "all" || type === "groups"
        ? prisma.group.findMany({
            where: { deletedAt: null, privacy: "PUBLIC" },
            orderBy: { memberCount: "desc" },
            take: 60,
          })
        : Promise.resolve([]),

      type === "all" || type === "audio"
        ? prisma.audioTrack.findMany({
            where: {
              deletedAt: null,
              isHidden: false,
              visibility: "PUBLIC",
              artist: { status: "ACTIVE", ...blockFilter },
            },
            include: {
              artist: { select: { id: true, username: true, displayName: true, profilePhotoUrl: true } },
              _count: { select: { likes: true, comments: true } },
            },
            orderBy: { playCount: "desc" },
            take: 60,
          })
        : Promise.resolve([]),
    ]);

    const cleanTagQuery = q.startsWith("#") ? q.slice(1) : q;

    const users = usersRaw
      .filter(
        (u) =>
          matchesNormalizedQuery(u.username, q) ||
          matchesNormalizedQuery(u.fullName, q) ||
          matchesNormalizedQuery(u.displayName, q),
      )
      .slice(0, 20);

    const posts = postsRaw
      .filter(
        (p) =>
          matchesNormalizedQuery(p.text, q) ||
          p.hashtags.some((h) => matchesNormalizedQuery(h, cleanTagQuery)),
      )
      .slice(0, 25);

    const reels = reelsRaw
      .filter(
        (r) =>
          matchesNormalizedQuery(r.caption, q) ||
          r.hashtags.some((h) => matchesNormalizedQuery(h, cleanTagQuery)),
      )
      .slice(0, 20);

    const groups = groupsRaw
      .filter(
        (g) =>
          matchesNormalizedQuery(g.name, q) ||
          matchesNormalizedQuery(g.description, q) ||
          matchesNormalizedQuery(g.slug, q),
      )
      .slice(0, 20);

    const audio = audioRaw
      .filter(
        (a) =>
          matchesNormalizedQuery(a.title, q) ||
          matchesNormalizedQuery(a.genre, q) ||
          matchesNormalizedQuery(a.artist.displayName ?? a.artist.username, q),
      )
      .slice(0, 20);

    return res.status(200).json({ users, posts, reels, groups, audio });
  } catch (err) {
    return next(err);
  }
});
