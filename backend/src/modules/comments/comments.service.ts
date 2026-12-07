import { loadPostForViewer } from "../posts/visibility.ts";
import { prisma } from "../../db/prisma.ts";
import { commentPublicSelect, type CreateCommentInput } from "./comments.schema.ts";
import { createNotification } from "../notifications/notifications.service.ts";

export type CreateCommentResult =
  | { ok: true; comment: unknown }
  | { ok: false; reason: "post_not_found" | "parent_not_found" | "parent_is_reply" };

export async function createComment(
  postId: string,
  authorId: string,
  input: CreateCommentInput,
): Promise<CreateCommentResult> {
  const post = await loadPostForViewer(postId, authorId);
  if (!post) return { ok: false, reason: "post_not_found" };

  let parentAuthorId: string | null = null;
  if (input.parentId) {
    const parent = await prisma.comment.findUnique({
      where: { id: input.parentId },
      select: { id: true, postId: true, parentId: true, authorId: true, deletedAt: true },
    });
    if (!parent || parent.deletedAt || parent.postId !== postId) {
      return { ok: false, reason: "parent_not_found" };
    }
    if (parent.parentId) {
      return { ok: false, reason: "parent_is_reply" };
    }
    parentAuthorId = parent.authorId;
  }

  const comment = await prisma.comment.create({
    data: {
      postId,
      authorId,
      parentId: input.parentId ?? null,
      text: input.text,
    },
    select: commentPublicSelect,
  });

  if (parentAuthorId) {
    await createNotification({
      recipientId: parentAuthorId,
      actorId: authorId,
      type: "COMMENT_REPLY",
      entityType: "post",
      entityId: postId,
      body: input.text.slice(0, 120),
    });
  } else {
    await createNotification({
      recipientId: post.authorId,
      actorId: authorId,
      type: "POST_COMMENT",
      entityType: "post",
      entityId: postId,
      body: input.text.slice(0, 120),
    });
  }

  return { ok: true, comment };
}

export type ListCommentsResult =
  | { ok: true; items: unknown[]; nextCursor: string | null }
  | { ok: false; reason: "post_not_found" };

export async function listComments(
  postId: string,
  viewerId: string | null,
  cursor: string | undefined,
  limit: number,
): Promise<ListCommentsResult> {
  const post = await loadPostForViewer(postId, viewerId);
  if (!post) return { ok: false, reason: "post_not_found" };

  const rows = await prisma.comment.findMany({
    where: {
      postId,
      parentId: null,
      deletedAt: null,
    },
    select: {
      ...commentPublicSelect,
      replies: {
        where: { deletedAt: null },
        select: commentPublicSelect,
        orderBy: { createdAt: "asc" },
      },
    },
    orderBy: { createdAt: "asc" },
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });

  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? items[items.length - 1].id : null;

  return { ok: true, items, nextCursor };
}

export type DeleteCommentResult =
  | { ok: true; alreadyDeleted: boolean }
  | { ok: false; reason: "not_found" | "forbidden" };

export async function deleteComment(
  commentId: string,
  userId: string,
): Promise<DeleteCommentResult> {
  const comment = await prisma.comment.findUnique({
    where: { id: commentId },
    select: {
      id: true,
      authorId: true,
      deletedAt: true,
      parentId: true,
      post: { select: { authorId: true, deletedAt: true } },
    },
  });
  if (!comment || comment.post.deletedAt) return { ok: false, reason: "not_found" };
  if (comment.authorId !== userId && comment.post.authorId !== userId) {
    return { ok: false, reason: "forbidden" };
  }
  if (comment.deletedAt) return { ok: true, alreadyDeleted: true };

  await prisma.$transaction([
    prisma.comment.update({ where: { id: commentId }, data: { deletedAt: new Date() } }),
    ...(comment.parentId === null
      ? [
          prisma.comment.updateMany({
            where: { parentId: commentId, deletedAt: null },
            data: { deletedAt: new Date() },
          }),
        ]
      : []),
  ]);

  return { ok: true, alreadyDeleted: false };
}
