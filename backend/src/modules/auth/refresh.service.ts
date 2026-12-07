import "dotenv/config";
import { prisma } from "../../db/prisma.ts";
import { audit } from "./audit.ts";
import type { SafeAuthUser } from "./login.service.ts";
import {
  issueAccessToken,
  generateRefreshToken,
  hashRefreshToken,
} from "./tokens.ts";

export type RefreshResult =
  | {
      ok: true;
      accessToken: string;
      newRefreshToken: string;
      newRefreshExpiresAt: Date;
      user: SafeAuthUser;
    }
  | { ok: false; reason: "missing" | "invalid" | "expired" | "revoked" | "reuse" };

export async function refresh(
  rawToken: string,
  meta: { ipAddress?: string; userAgent?: string } = {},
): Promise<RefreshResult> {
  if (!rawToken) return { ok: false, reason: "missing" };

  const tokenHash = hashRefreshToken(rawToken);
  const session = await prisma.session.findUnique({ where: { refreshTokenHash: tokenHash } });

  if (!session) {
    await audit({ action: "refresh.invalid", ...meta });
    return { ok: false, reason: "invalid" };
  }

  if (session.revokedAt) {
    await prisma.session.updateMany({
      where: { userId: session.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await audit({ userId: session.userId, action: "refresh.reuse_detected", metadata: { sessionId: session.id }, ...meta });
    return { ok: false, reason: "reuse" };
  }

  if (session.expiresAt.getTime() < Date.now()) {
    await audit({ userId: session.userId, action: "refresh.expired", metadata: { sessionId: session.id }, ...meta });
    return { ok: false, reason: "expired" };
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      username: true,
      email: true,
      fullName: true,
      displayName: true,
      role: true,
      status: true,
      language: true,
      profilePhotoUrl: true,
      coverPhotoUrl: true,
      isCreator: true,
      isPrivate: true,
      defaultPostVisibility: true,
      messagePrivacy: true,
      showOnlineStatus: true,
      dataSaver: true,
      ethiopianCalendar: true,
    },
  });
  if (!user || user.status !== "ACTIVE") {
    await prisma.session.update({ where: { id: session.id }, data: { revokedAt: new Date() } });
    await audit({ userId: session.userId, action: "refresh.user_inactive", ...meta });
    return { ok: false, reason: "invalid" };
  }

  const next = generateRefreshToken();
  await prisma.$transaction([
    prisma.session.update({ where: { id: session.id }, data: { revokedAt: new Date() } }),
    prisma.session.create({
      data: {
        userId: user.id,
        refreshTokenHash: next.hash,
        expiresAt: next.expiresAt,
        userAgent: meta.userAgent ?? null,
        ipAddress: meta.ipAddress ?? null,
      },
    }),
    prisma.user.update({
      where: { id: user.id },
      data: { lastActiveAt: new Date() },
    }),
  ]);

  const accessToken = await issueAccessToken(user.id, user.role);
  await audit({ userId: user.id, action: "refresh.success", ...meta });

  const { status: _status, ...safeUser } = user;
  return {
    ok: true,
    accessToken,
    newRefreshToken: next.raw,
    newRefreshExpiresAt: next.expiresAt,
    user: safeUser,
  };
}
