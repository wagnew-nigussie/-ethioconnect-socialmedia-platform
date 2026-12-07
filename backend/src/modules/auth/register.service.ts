import "dotenv/config";
import bcrypt from "bcryptjs";
import { prisma } from "../../db/prisma.ts";
import type { RegisterInput } from "../../validation/auth.schema.ts";
import { issueVerificationToken } from "./verify.service.ts";

export class ConflictError extends Error {
  constructor(public field: "email" | "username") {
    super(`${field} already in use`);
    this.name = "ConflictError";
  }
}

export async function registerUser(input: RegisterInput) {
  const existing = await prisma.user.findFirst({
    where: {
      OR: [
        { email: input.email.toLowerCase() },
        { username: input.username },
      ],
    },
    select: { email: true, username: true },
  });
  if (existing) {
    if (existing.email.toLowerCase() === input.email.toLowerCase()) throw new ConflictError("email");
    if (existing.username.toLowerCase() === input.username.toLowerCase())
      throw new ConflictError("username");
  }

  const passwordHash = await bcrypt.hash(input.password, 12);

  const user = await prisma.user.create({
    data: {
      email: input.email.toLowerCase(),
      username: input.username,
      fullName: input.fullName,
      displayName: input.fullName.slice(0, 50),
      passwordHash,
      status: "PENDING_VERIFICATION",
      termsVersion: "1.0",
      termsAcceptedAt: new Date(),
    },
    select: { id: true, email: true, username: true },
  });

  await issueVerificationToken(user.id, user.email, input.fullName);

  return user;
}
