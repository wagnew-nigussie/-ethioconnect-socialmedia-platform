import { prisma } from "../../db/prisma.ts";
import { postPublicSelect, type CreatePostInput } from "./posts.schema.ts";

export type CreatePostResult =
  | { ok: true; post: unknown }
  | { ok: false; reason: "unknown_mentions"; missing: string[] };

export async function createPost(
  authorId: string,
  input: CreatePostInput,
): Promise<CreatePostResult> {
  const mentionUsernames = Array.from(new Set((input.mentions ?? []).map((m) => m.toLowerCase())));

  let mentionUsers: { id: string; username: string }[] = [];
  if (mentionUsernames.length > 0) {
    mentionUsers = await prisma.user.findMany({
      where: { username: { in: mentionUsernames } },
      select: { id: true, username: true },
    });
    const found = new Set(mentionUsers.map((u) => u.username.toLowerCase()));
    const missing = mentionUsernames.filter((u) => !found.has(u));
    if (missing.length > 0) {
      return { ok: false, reason: "unknown_mentions", missing };
    }
  }

  const hashtags = Array.from(
    new Set((input.hashtags ?? []).map((h) => h.toLowerCase())),
  );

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

  return { ok: true, post };
}
export type EditPostResult =
  | { ok: true; post: unknown }
  | { ok: false; reason: "not_found" | "forbidden" | "time_window" };

const EDIT_WINDOW_MS = 15 * 60 * 1000;

export async function editPost(
  postId: string,
  userId: string,
  input: { text?: string; hashtags?: string[] },
): Promise<EditPostResult> {
  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { id: true, authorId: true, createdAt: true, deletedAt: true },
  });
  if (!post || post.deletedAt) return { ok: false, reason: "not_found" };
  if (post.authorId !== userId) return { ok: false, reason: "forbidden" };
  if (Date.now() - post.createdAt.getTime() > EDIT_WINDOW_MS) {
    return { ok: false, reason: "time_window" };
  }

  const data: Record<string, unknown> = {};
  if (input.text !== undefined) data.text = input.text && input.text.trim().length > 0 ? input.text : null;
  if (input.hashtags !== undefined) {
    data.hashtags = Array.from(new Set(input.hashtags.map((h) => h.toLowerCase())));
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