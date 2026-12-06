import "dotenv/config";
import { prisma } from "../../db/prisma.ts";
import { audit } from "./audit.ts";
import { hashRefreshToken } from "./tokens.ts";

export async function logoutCurrent(rawToken: string, meta: { ipAddress?: string; userAgent?: string } = {}): Promise<{ ok: boolean }> {
  if (!rawToken) return { ok: false };
  const tokenHash = hashRefreshToken(rawToken);
  const session = await prisma.session.findUnique({ where: { refreshTokenHash: tokenHash } });
  if (!session) return { ok: false };
  if (!session.revokedAt) {
    await prisma.session.update({ where: { id: session.id }, data: { revokedAt: new Date() } });
    await audit({ userId: session.userId, action: "logout.current", metadata: { sessionId: session.id }, ...meta });
  }
  return { ok: true };
}

export async function logoutAll(userId: string, meta: { ipAddress?: string; userAgent?: string } = {}): Promise<{ count: number }> {
  const result = await prisma.session.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  await audit({ userId, action: "logout.all", metadata: { count: result.count }, ...meta });
  return { count: result.count };
}

export async function invalidateAllSessions(userId: string): Promise<number> {
  const result = await prisma.session.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return result.count;
}