import { prisma } from "../../db/prisma.ts";
import { postPublicSelect, type CreatePostInput, type UpdatePostInput } from "./posts.schema.ts";
import { canViewPost } from "./visibility.ts";
import { createNotification } from "../notifications/notifications.service.ts";

export type CreatePostResult =
  | { ok: true; post: unknown }
  | { ok: false; reason: "unknown_mentions"; missing: string[] }
  | { ok: false; reason: "group_forbidden" };

function extractHashtags(text?: string | null): string[] {
  if (!text) return [];
  const matches = text.match(/#([\p{L}\p{N}_]+)/gu) ?? [];
  return Array.from(new Set(matches.map((m) => m.slice(1).toLowerCase()))).slice(0, 10);
}

function extractMentions(text?: string | null): string[] {
  if (!text) return [];
  const matches = text.match(/@([A-Za-z][A-Za-z0-9_]{2,29})/g) ?? [];
  return Array.from(new Set(matches.map((m) => m.slice(1).toLowerCase()))).slice(0, 10);
}

export async function createPost(
  authorId: string,
  input: CreatePostInput,
): Promise<CreatePostResult> {
  if (input.groupId) {
    const member = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId: input.groupId, userId: authorId } },
      select: { status: true },
    });
    if (!member || member.status !== "ACTIVE") {
      return { ok: false, reason: "group_forbidden" };
    }
  }

  const explicitMentions = (input.mentions ?? []).map((m) => m.toLowerCase());
  const mentionUsernames = explicitMentions.length > 0 ? Array.from(new Set(explicitMentions)) : extractMentions(input.text);

  let mentionUsers: { id: string; username: string }[] = [];
  if (mentionUsernames.length > 0) {
    mentionUsers = await prisma.user.findMany({
      where: { username: { in: mentionUsernames } },
      select: { id: true, username: true },
    });
    if (explicitMentions.length > 0) {
      const found = new Set(mentionUsers.map((u) => u.username.toLowerCase()));
      const missing = mentionUsernames.filter((u) => !found.has(u));
      if (missing.length > 0) {
        return { ok: false, reason: "unknown_mentions", missing };
      }
    }
  }

  const explicitTags = (input.hashtags ?? []).map((h) => h.toLowerCase());
  const hashtags = Array.from(
    new Set(explicitTags.length > 0 ? explicitTags : extractHashtags(input.text)),
  ).slice(0, 10);

  const user = await prisma.user.findUnique({
    where: { id: authorId },
    select: { defaultPostVisibility: true },
  });
  const visibility = input.visibility ?? user?.defaultPostVisibility ?? "PUBLIC";
  const media = input.media ?? [];

  const post = await prisma.post.create({
    data: {
      authorId,
      text: input.text && input.text.trim().length > 0 ? input.text : null,
      visibility,
      hashtags,
      groupId: input.groupId ?? null,
      media: {
        create: media.map((m, idx) => ({
          url: m.url,
          kind: m.kind,
          width: m.width ?? null,
          height: m.height ?? null,
          order: idx,
        })),
      },
      mentions: {
        create: mentionUsers.map((u) => ({ userId: u.id })),
      },
    },
    select: postPublicSelect,
  });

  for (const mUser of mentionUsers) {
    await createNotification({
      recipientId: mUser.id,
      actorId: authorId,
      type: "MENTION",
      entityType: "post",
      entityId: post.id,
      body: input.text?.slice(0, 120),
    });
  }

  return { ok: true, post };
}

export async function getPostById(postId: string, viewerId: string | null, viewerRole?: string | null) {
  const row = await prisma.post.findUnique({
    where: { id: postId },
    select: {
      ...postPublicSelect,
      _count: { select: { likes: true, comments: true, shares: true, bookmarks: true } },
      ...(viewerId
        ? {
            likes: { where: { userId: viewerId }, select: { id: true } },
            bookmarks: { where: { userId: viewerId }, select: { userId: true } },
          }
        : {}),
    },
  });
  if (!row) return null;
  const visible = await canViewPost(viewerId, row, viewerRole);
  if (!visible) return null;

  const anyRow = row as typeof row & { likes?: unknown[]; bookmarks?: unknown[] };
  return {
    ...row,
    edited: row.updatedAt.getTime() > row.createdAt.getTime(),
    likeCount: row._count.likes,
    commentCount: row._count.comments,
    shareCount: row._count.shares,
    bookmarkCount: row._count.bookmarks,
    likedByMe: Array.isArray(anyRow.likes) ? anyRow.likes.length > 0 : false,
    bookmarkedByMe: Array.isArray(anyRow.bookmarks) ? anyRow.bookmarks.length > 0 : false,
  };
}

export type EditPostResult =
  | { ok: true; post: unknown }
  | { ok: false; reason: "not_found" | "forbidden" | "time_window" };

const EDIT_WINDOW_MS = 15 * 60 * 1000;

export async function editPost(
  postId: string,
  userId: string,
  input: UpdatePostInput,
): Promise<EditPostResult> {
  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { id: true, authorId: true, createdAt: true, deletedAt: true },
  });
  if (!post || post.deletedAt) return { ok: false, reason: "not_found" };
  if (post.authorId !== userId) return { ok: false, reason: "forbidden" };

  const editingBody = input.text !== undefined || input.hashtags !== undefined;
  if (editingBody && Date.now() - post.createdAt.getTime() > EDIT_WINDOW_MS) {
    return { ok: false, reason: "time_window" };
  }

  const data: Record<string, unknown> = {};
  if (input.text !== undefined) data.text = input.text && input.text.trim().length > 0 ? input.text : null;
  if (input.hashtags !== undefined) {
    data.hashtags = Array.from(new Set(input.hashtags.map((h) => h.toLowerCase())));
  }
  if (input.visibility !== undefined) {
    data.visibility = input.visibility;
  }

  const updated = await prisma.post.update({
    where: { id: postId },
    data,
    select: postPublicSelect,
  });
  return { ok: true, post: updated };
}

export type DeletePostResult =
  | { ok: true; alreadyDeleted: boolean }
  | { ok: false; reason: "not_found" | "forbidden" };

export async function softDeletePost(postId: string, userId: string): Promise<DeletePostResult> {
  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { id: true, authorId: true, deletedAt: true },
  });
  if (!post) return { ok: false, reason: "not_found" };
  if (post.authorId !== userId) return { ok: false, reason: "forbidden" };
  if (post.deletedAt) return { ok: true, alreadyDeleted: true };
  await prisma.post.update({ where: { id: postId }, data: { deletedAt: new Date() } });
  return { ok: true, alreadyDeleted: false };
}

export async function sharePost(
  postId: string,
  userId: string,
  input: { text?: string; visibility: "PUBLIC" | "FOLLOWERS" | "PRIVATE" },
) {
  const original = await prisma.post.findUnique({
    where: { id: postId },
    select: {
      id: true,
      authorId: true,
      visibility: true,
      deletedAt: true,
      isHidden: true,
      group: { select: { privacy: true } },
    },
  });
  if (!original || original.deletedAt || original.isHidden) {
    return { ok: false as const, reason: "not_found" as const };
  }
  if (original.visibility !== "PUBLIC") {
    return { ok: false as const, reason: "not_shareable" as const };
  }
  if (original.group?.privacy === "PRIVATE") {
    return { ok: false as const, reason: "not_shareable" as const };
  }

  const shared = await prisma.post.create({
    data: {
      authorId: userId,
      text: input.text?.trim() || null,
      visibility: input.visibility,
      sharedFromPostId: original.id,
      hashtags: extractHashtags(input.text),
    },
    select: postPublicSelect,
  });

  await createNotification({
    recipientId: original.authorId,
    actorId: userId,
    type: "POST_SHARE",
    entityType: "post",
    entityId: shared.id,
  });

  return { ok: true as const, post: shared };
}

export async function bookmarkPost(postId: string, userId: string) {
  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { id: true, authorId: true, visibility: true, deletedAt: true, isHidden: true },
  });
  if (!post || !(await canViewPost(userId, post))) {
    return { ok: false as const, reason: "not_found" as const };
  }
  await prisma.bookmark.upsert({
    where: { userId_postId: { userId, postId } },
    update: {},
    create: { userId, postId },
  });
  return { ok: true as const, bookmarked: true };
}

export async function unbookmarkPost(postId: string, userId: string) {
  await prisma.bookmark.deleteMany({ where: { userId, postId } });
  return { ok: true as const, bookmarked: false };
}

export async function listBookmarks(userId: string, cursor: string | undefined, limit: number) {
  const rows = await prisma.bookmark.findMany({
    where: { userId, post: { deletedAt: null, isHidden: false } },
    include: {
      post: {
        select: {
          ...postPublicSelect,
          _count: { select: { likes: true, comments: true, shares: true, bookmarks: true } },
          likes: { where: { userId }, select: { id: true } },
        },
      },
    },
    orderBy: [{ createdAt: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { userId_postId: { userId, postId: cursor } }, skip: 1 } : {}),
  });

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? page[page.length - 1].postId : null;

  const items = page.map((b) => {
    const p = b.post;
    return {
      ...p,
      edited: p.updatedAt.getTime() > p.createdAt.getTime(),
      likeCount: p._count.likes,
      commentCount: p._count.comments,
      shareCount: p._count.shares,
      bookmarkCount: p._count.bookmarks,
      likedByMe: p.likes.length > 0,
      bookmarkedByMe: true,
      bookmarkedAt: b.createdAt,
    };
  });

  return { items, nextCursor };
}
