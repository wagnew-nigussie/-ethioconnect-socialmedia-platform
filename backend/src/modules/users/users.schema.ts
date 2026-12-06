import { z } from "zod";

export const updateProfileSchema = z.object({
  displayName: z.string().min(2).max(50).optional(),
  bio: z.string().max(300).optional(),
  location: z.string().max(100).optional(),
  website: z.union([z.string().url().max(200), z.literal("")]).optional(),
  language: z.enum(["en", "am"]).optional(),
    isPrivate: z.boolean().optional(),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const publicProfileSelect = {
  id: true,
  username: true,
  fullName: true,
  displayName: true,
  bio: true,
  location: true,
  website: true,
  language: true,
  profilePhotoUrl: true,
  coverPhotoUrl: true,
  role: true,
  createdAt: true,
} as const;