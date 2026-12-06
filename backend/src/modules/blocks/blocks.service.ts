import { prisma } from "../../db/prisma.ts";
import { blockListItemSelect } from "./blocks.schema.ts";

export type BlockResult =
  | { ok: true; alreadyBlocked: boolean }
  | { ok: false; reason: "self" | "not_found" };

export async function blockUser(
  blockerId: string,
  targetUsername: string,
): Promise<BlockResult> {
  const target = await prisma.user.findUnique({
    where: { username: targetUsername },
    select: { id: true },
  });
  if (!target) return { ok: false, reason: "not_found" };
  if (target.id === blockerId) return { ok: false, reason: "self" };

  const existing = await prisma.block.findUnique({
    where: { blockerId_blockedId: { blockerId, blockedId: target.id } },
    select: { id: true },
  });
  if (existing) return { ok: true, alreadyBlocked: true };

  await prisma.$transaction([
    prisma.block.create({ data: { blockerId, blockedId: target.id } }),
    prisma.follow.deleteMany({
      where: {
        OR: [
          { followerId: blockerId, followingId: target.id },
          { followerId: target.id, followingId: blockerId },
        ],
      },
    }),
  ]);

  return { ok: true, alreadyBlocked: false };
}

export type UnblockResult =
  | { ok: true; removed: boolean }
  | { ok: false; reason: "not_found" };

export async function unblockUser(
  blockerId: string,
  targetUsername: string,
): Promise<UnblockResult> {
  const target = await prisma.user.findUnique({
    where: { username: targetUsername },
    select: { id: true },
  });
  if (!target) return { ok: false, reason: "not_found" };

  const result = await prisma.block.deleteMany({
    where: { blockerId, blockedId: target.id },
  });
  return { ok: true, removed: result.count > 0 };
}

export type ListBlocksResult = { ok: true; items: unknown[]; nextCursor: string | null };

export async function listBlocks(
  viewerId: string,
  cursor: string | undefined,
  limit: number,
): Promise<ListBlocksResult> {
  const rows = await prisma.block.findMany({
    where: { blockerId: viewerId },
    select: blockListItemSelect,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? page[page.length - 1].id : null;
  return { ok: true, items: page, nextCursor };
}