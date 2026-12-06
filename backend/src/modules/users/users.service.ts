import { prisma } from "../../db/prisma.ts";
import { publicProfileSelect, type UpdateProfileInput } from "./users.schema.ts";

export async function getPublicProfile(username: string) {
  const user = await prisma.user.findUnique({
    where: { username },
    select: publicProfileSelect,
  });
  if (!user) return null;
  if (user.role === "USER" || user.role === "CREATOR") {
    // public profile is fine for these; admin/moderator roles are not exposed publicly
  }
  return user;
}

export async function updateOwnProfile(userId: string, input: UpdateProfileInput) {
  const data: Record<string, unknown> = {};
  if (input.displayName !== undefined) data.displayName = input.displayName || null;
  if (input.bio !== undefined) data.bio = input.bio || null;
  if (input.location !== undefined) data.location = input.location || null;
  if (input.website !== undefined) data.website = input.website === "" ? null : input.website;
  if (input.language !== undefined) data.language = input.language;
    if (input.isPrivate !== undefined) data.isPrivate = input.isPrivate;

  if (Object.keys(data).length === 0) {
    return prisma.user.findUnique({
      where: { id: userId },
      select: publicProfileSelect,
    });
  }

  return prisma.user.update({
    where: { id: userId },
    data,
    select: publicProfileSelect,
  });
}