import crypto from "node:crypto";
import "dotenv/config";
import { prisma } from "../../db/prisma.ts";
import { consoleEmailProvider, type EmailProvider } from "./email/email.provider.ts";

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const emailProvider: EmailProvider = consoleEmailProvider;

function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

export async function issueVerificationToken(userId: string, email: string, fullName: string) {
  const raw = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(raw);
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);

  await prisma.emailVerificationToken.create({
    data: { userId, tokenHash, expiresAt },
  });

  const baseUrl = process.env.APP_BASE_URL ?? "http://localhost:4000";
  const verificationUrl = `${baseUrl}/api/auth/verify-email?token=${raw}`;

  await emailProvider.sendVerificationEmail({ to: email, fullName, verificationUrl });
}

export type VerifyResult =
  | { ok: true }
  | { ok: false; reason: "invalid" | "expired" | "used" };

export async function verifyEmail(rawToken: string): Promise<VerifyResult> {
  const tokenHash = hashToken(rawToken);
  const row = await prisma.emailVerificationToken.findUnique({ where: { tokenHash } });
  if (!row) return { ok: false, reason: "invalid" };
  if (row.usedAt) return { ok: false, reason: "used" };
  if (row.expiresAt.getTime() < Date.now()) return { ok: false, reason: "expired" };

  await prisma.$transaction([
    prisma.emailVerificationToken.update({
      where: { id: row.id },
      data: { usedAt: new Date() },
    }),
    prisma.user.update({
      where: { id: row.userId },
      data: { emailVerifiedAt: new Date(), status: "ACTIVE" },
    }),
  ]);

  return { ok: true };
}

export async function canResend(userId: string): Promise<boolean> {
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const count = await prisma.emailVerificationToken.count({
    where: { userId, createdAt: { gte: oneHourAgo } },
  });
  return count < 3;
}
