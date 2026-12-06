import bcrypt from "bcryptjs";
import { prisma } from "../../db/prisma.ts";
import { audit } from "./audit.ts";
import { issueAccessToken, generateRefreshToken } from "./tokens.ts";

const MAX_FAILED = 5;
const LOCK_MS = 15 * 60 * 1000;

export type LoginResult =
  | { ok: true; accessToken: string; refreshToken: string; refreshExpiresAt: Date; userId: string; }
  | { ok: false; reason: "invalid" | "locked" | "unverified" | "suspended" | "deactivated" | "pending_deletion"; };

export async function login(
  identifier: string,
  password: string,
  meta: { ipAddress?: string; userAgent?: string } = {},
): Promise<LoginResult> {
  const user = await prisma.user.findFirst({
    where: { OR: [{ email: identifier }, { username: identifier }] },
    select: {
      id: true, email: true, username: true, passwordHash: true, role: true,
      status: true, failedLoginCount: true, lockedUntil: true,
    },
  });
    console.log("[login.debug]", {
    identifier,
    found: !!user,
    email: user?.email,
    username: user?.username,
    hashLen: user?.passwordHash?.length,
    hashStart: user?.passwordHash?.slice(0, 10),
    status: user?.status,
    failedLoginCount: user?.failedLoginCount,
    lockedUntil: user?.lockedUntil,
  });

  const invalid = async (): Promise<LoginResult> => {
    await audit({ action: "login.failed", metadata: { identifier }, ...meta });
    return { ok: false, reason: "invalid" };
  };

  if (!user) return invalid();

  if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
    return { ok: false, reason: "locked" };
  }

  const passwordOk = await bcrypt.compare(password, user.passwordHash);
    console.log("[login.debug] passwordOk:", passwordOk);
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
  if (user.status === "SUSPENDED") return { ok: false, reason: "suspended" };
  if (user.status === "DEACTIVATED") return { ok: false, reason: "deactivated" };
  if (user.status === "PENDING_DELETION") return { ok: false, reason: "pending_deletion" };

  const accessToken = await issueAccessToken(user.id, user.role);
  const refresh = generateRefreshToken();

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { failedLoginCount: 0, lockedUntil: null },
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
  };
}
