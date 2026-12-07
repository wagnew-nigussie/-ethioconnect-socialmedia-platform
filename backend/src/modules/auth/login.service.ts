import bcrypt from "bcryptjs";
import { prisma } from "../../db/prisma.ts";
import { audit } from "./audit.ts";
import { issueAccessToken, generateRefreshToken } from "./tokens.ts";

const MAX_FAILED = 5;
const LOCK_MS = 15 * 60 * 1000;
const DELETION_GRACE_MS = 30 * 24 * 60 * 60 * 1000;

export interface SafeAuthUser {
  id: string;
  username: string;
  email: string;
  fullName: string;
  displayName: string | null;
  role: string;
  language: string;
  profilePhotoUrl: string | null;
  coverPhotoUrl: string | null;
  isCreator: boolean;
  isPrivate: boolean;
  defaultPostVisibility: string;
  messagePrivacy: string;
  showOnlineStatus: boolean;
  dataSaver: boolean;
  ethiopianCalendar: boolean;
}

export type LoginResult =
  | {
      ok: true;
      accessToken: string;
      refreshToken: string;
      refreshExpiresAt: Date;
      userId: string;
      user: SafeAuthUser;
      reactivated?: boolean;
    }
  | { ok: false; reason: "invalid" | "locked" | "unverified" | "suspended" | "deactivated" | "pending_deletion" };

export async function login(
  identifier: string,
  password: string,
  meta: { ipAddress?: string; userAgent?: string } = {},
): Promise<LoginResult> {
  const user = await prisma.user.findFirst({
    where: { OR: [{ email: identifier }, { username: identifier }] },
    select: {
      id: true,
      email: true,
      username: true,
      fullName: true,
      displayName: true,
      passwordHash: true,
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
      failedLoginCount: true,
      lockedUntil: true,
      suspendedUntil: true,
      deletionRequestedAt: true,
      deletedAt: true,
    },
  });

  const invalid = async (): Promise<LoginResult> => {
    await audit({ action: "login.failed", metadata: { identifier }, ...meta });
    return { ok: false, reason: "invalid" };
  };

  if (!user || user.deletedAt) return invalid();

  if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
    return { ok: false, reason: "locked" };
  }

  const passwordOk = await bcrypt.compare(password, user.passwordHash);
  if (!passwordOk) {
    const newCount = user.failedLoginCount + 1;
    if (newCount >= MAX_FAILED) {
      const lockedUntil = new Date(Date.now() + LOCK_MS);
      await prisma.user.update({
        where: { id: user.id },
        data: { failedLoginCount: newCount, lockedUntil },
      });
      await audit({
        userId: user.id,
        action: "account.locked",
        metadata: { failedLoginCount: newCount },
        ...meta,
      });
      return { ok: false, reason: "locked" };
    }
    await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginCount: newCount },
    });
    return invalid();
  }

  if (user.status === "PENDING_VERIFICATION") return { ok: false, reason: "unverified" };

  if (user.status === "SUSPENDED") {
    if (user.suspendedUntil && user.suspendedUntil.getTime() <= Date.now()) {
      await prisma.user.update({
        where: { id: user.id },
        data: { status: "ACTIVE", suspendedUntil: null },
      });
    } else {
      return { ok: false, reason: "suspended" };
    }
  }

  let reactivated = false;
  if (user.status === "DEACTIVATED") {
    reactivated = true;
    await audit({ userId: user.id, action: "account.reactivated", ...meta });
  } else if (user.status === "PENDING_DELETION") {
    if (
      user.deletionRequestedAt &&
      Date.now() - user.deletionRequestedAt.getTime() <= DELETION_GRACE_MS
    ) {
      reactivated = true;
      await audit({ userId: user.id, action: "account.deletion_cancelled", ...meta });
    } else {
      return { ok: false, reason: "pending_deletion" };
    }
  }

  const accessToken = await issueAccessToken(user.id, user.role);
  const refresh = generateRefreshToken();

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: {
        status: "ACTIVE",
        deactivatedAt: null,
        deletionRequestedAt: null,
        failedLoginCount: 0,
        lockedUntil: null,
        lastActiveAt: new Date(),
      },
    }),
    prisma.session.create({
      data: {
        userId: user.id,
        refreshTokenHash: refresh.hash,
        expiresAt: refresh.expiresAt,
        userAgent: meta.userAgent ?? null,
        ipAddress: meta.ipAddress ?? null,
      },
    }),
  ]);

  await audit({ userId: user.id, action: "login.success", ...meta });

  return {
    ok: true,
    accessToken,
    refreshToken: refresh.raw,
    refreshExpiresAt: refresh.expiresAt,
    userId: user.id,
    reactivated,
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      fullName: user.fullName,
      displayName: user.displayName,
      role: user.role,
      language: user.language,
      profilePhotoUrl: user.profilePhotoUrl,
      coverPhotoUrl: user.coverPhotoUrl,
      isCreator: user.isCreator,
      isPrivate: user.isPrivate,
      defaultPostVisibility: user.defaultPostVisibility,
      messagePrivacy: user.messagePrivacy,
      showOnlineStatus: user.showOnlineStatus,
      dataSaver: user.dataSaver,
      ethiopianCalendar: user.ethiopianCalendar,
    },
  };
}
