import { prisma } from "../../db/prisma.ts";
import { audit } from "../auth/audit.ts";
import { autoActionReportsForTarget } from "./admin-report-action.service.ts";

export type HideResult =
  | { ok: true; isHidden: boolean; alreadyHidden: boolean }
  | { ok: false; reason: "not_found" };

async function loadPost(postId: string) {
  return prisma.post.findUnique({
    where: { id: postId },
    select: { id: true, isHidden: true, deletedAt: true },
  });
}

export async function hidePost(
  postId: string,
  moderatorId: string,
  meta: { ipAddress?: string; userAgent?: string } = {},
): Promise<HideResult> {
  const post = await loadPost(postId);
  if (!post || post.deletedAt) return { ok: false, reason: "not_found" };

  if (post.isHidden) {
    return { ok: true, isHidden: true, alreadyHidden: true };
  }

  await prisma.post.update({ where: { id: postId }, data: { isHidden: true } });

  await autoActionReportsForTarget("post", postId, moderatorId, "Content hidden");

  await audit({
    userId: moderatorId,
    action: "post.hidden",
    metadata: { postId },
    ...meta,
  });

  return { ok: true, isHidden: true, alreadyHidden: false };
}

export async function unhidePost(
  postId: string,
  moderatorId: string,
  meta: { ipAddress?: string; userAgent?: string } = {},
): Promise<HideResult> {
  const post = await loadPost(postId);
  if (!post || post.deletedAt) return { ok: false, reason: "not_found" };

  if (!post.isHidden) {
    return { ok: true, isHidden: false, alreadyHidden: false };
  }

  await prisma.post.update({ where: { id: postId }, data: { isHidden: false } });

  await audit({
    userId: moderatorId,
    action: "post.unhidden",
    metadata: { postId },
    ...meta,
  });

  return { ok: true, isHidden: false, alreadyHidden: false };
}