import { z } from "zod";

export const usernameParamSchema = z.object({
  username: z.string().min(3).max(30),
});

export type UsernameParam = z.infer<typeof usernameParamSchema>;

export const followPublicSelect = {
  id: true,
  followerId: true,
  followingId: true,
  status: true,
  createdAt: true,
  follower: {
    select: { id: true, username: true, displayName: true, profilePhotoUrl: true },
  },
  following: {
    select: { id: true, username: true, displayName: true, profilePhotoUrl: true },
  },
} as const;

export const listFollowsQuerySchema = z.object({
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type ListFollowsQuery = z.infer<typeof listFollowsQuerySchema>;

export const followListItemSelect = {
  id: true,
  createdAt: true,
  follower: {
    select: { id: true, username: true, displayName: true, profilePhotoUrl: true },
  },
  following: {
    select: { id: true, username: true, displayName: true, profilePhotoUrl: true },
  },
} as const;