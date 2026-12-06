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