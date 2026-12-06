import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import "dotenv/config";
import { prisma } from "../../db/prisma.ts";
import { audit } from "./audit.ts";
import { consoleEmailProvider, type EmailProvider } from "./email/email.provider.ts";
import { invalidateAllSessions } from "./logout.service.ts";

const TOKEN_TTL_MS = 60 * 60 * 1000;
const RESET_LIMIT_PER_HOUR = 3;
const emailProvider: EmailProvider = consoleEmailProvider;

function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

export async function requestPasswordReset(email: string, meta: { ipAddress?: string; userAgent?: string } = {}): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, fullName: true },
  });
  if (!user) {
    await audit({ action: "password.reset.requested", metadata: { email, exists: false }, ...meta });
    return;
  }

  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const recent = await prisma.passwordResetToken.count({
    where: { userId: user.id, createdAt: { gte: oneHourAgo } },
  });
  if (recent >= RESET_LIMIT_PER_HOUR) {
    await audit({ userId: user.id, action: "password.reset.rate_limited", ...meta });
    return;
  }

  const raw = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(raw);
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);

  await prisma.passwordResetToken.create({ data: { userId: user.id, tokenHash, expiresAt } });

  const baseUrl = process.env.APP_BASE_URL ?? "http://localhost:4000";
  const resetUrl = `${baseUrl}/api/auth/reset-password?token=${raw}`;

  await emailProvider.sendPasswordResetEmail({ to: user.email, fullName: user.fullName, resetUrl });
  await audit({ userId: user.id, action: "password.reset.sent", ...meta });
}

export type ResetResult = { ok: true } | { ok: false; reason: "invalid" | "used" | "expired" };

export async function resetPassword(rawToken: string, newPassword: string): Promise<ResetResult> {
  const tokenHash = hashToken(rawToken);
  const row = await prisma.passwordResetToken.findUnique({ where: { tokenHash } });
  if (!row) return { ok: false, reason: "invalid" };
  if (row.usedAt) return { ok: false, reason: "used" };
  if (row.expiresAt.getTime() < Date.now()) return { ok: false, reason: "expired" };

  const passwordHash = await bcrypt.hash(newPassword, 10);

  await prisma.$transaction([
    prisma.passwordResetToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
    prisma.user.update({ where: { id: row.userId }, data: { passwordHash } }),
  ]);

  await invalidateAllSessions(row.userId);
  await audit({ userId: row.userId, action: "password.reset.completed" });

  return { ok: true };
}

export type ChangeResult = { ok: true } | { ok: false; reason: "invalid_current" };

export async function changePassword(userId: string, currentPassword: string, newPassword: string, meta: { ipAddress?: string; userAgent?: string } = {}): Promise<ChangeResult> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { passwordHash: true } });
  if (!user) return { ok: false, reason: "invalid_current" };

  const ok = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!ok) {
    await audit({ userId, action: "password.change.failed", ...meta });
    return { ok: false, reason: "invalid_current" };
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await prisma.user.update({ where: { id: userId }, data: { passwordHash } });
  await invalidateAllSessions(userId);
  await audit({ userId, action: "password.change.completed", ...meta });
  return { ok: true };
}