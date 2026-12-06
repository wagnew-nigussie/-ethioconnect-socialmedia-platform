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
    where: { OR: [{ email: input.email }, { username: input.username }] },
    select: { email: true, username: true },
  });
  if (existing) {
    if (existing.email === input.email) throw new ConflictError("email");
    if (existing.username.toLowerCase() === input.username.toLowerCase())
      throw new ConflictError("username");
  }

  const passwordHash = await bcrypt.hash(input.password, 10);

  const user = await prisma.user.create({
    data: {
      email: input.email,
      username: input.username,
      fullName: input.fullName,
      passwordHash,
      status: "PENDING_VERIFICATION",
    },
    select: { id: true, email: true, username: true },
  });

  await issueVerificationToken(user.id, user.email, input.fullName);

  return user;
}
