import { prisma } from "../../db/prisma.ts";
import { followListItemSelect } from "./follows.schema.ts";
import { canViewUserProfileLists } from "../users/profile-visibility.ts";
import type { ViewerId } from "../users/profile-visibility.ts";

export type ListDirection = "followers" | "following";

export type ListResult =
  | { ok: true; items: unknown[]; nextCursor: string | null }
  | { ok: false; reason: "not_found" | "not_visible" };

export async function listFollows(
  targetUsername: string,
  direction: ListDirection,
  viewerId: ViewerId,
  cursor: string | undefined,
  limit: number,
): Promise<ListResult> {
  const check = await canViewUserProfileLists(viewerId, targetUsername);
  if (!check.targetId) return { ok: false, reason: "not_found" };
  if (!check.visible) return { ok: false, reason: "not_visible" };

  const where =
    direction === "followers"
      ? {
          followingId: check.targetId,
          status: "accepted",
          ...(viewerId
            ? {
                follower: {
                  blockers: { none: { blockedId: viewerId } },
                  blockedBy: { none: { blockerId: viewerId } },
                },
              }
            : {}),
        }
      : {
          followerId: check.targetId,
          status: "accepted",
          ...(viewerId
            ? {
                following: {
                  blockers: { none: { blockedId: viewerId } },
                  blockedBy: { none: { blockerId: viewerId } },
                },
              }
            : {}),
        };

  const rows = await prisma.follow.findMany({
    where,
    select: followListItemSelect,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? page[page.length - 1].id : null;

  const items = page.map((row) => ({
    followId: row.id,
    createdAt: row.createdAt,
    user: direction === "followers" ? row.follower : row.following,
  }));

  return { ok: true, items, nextCursor };
}