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