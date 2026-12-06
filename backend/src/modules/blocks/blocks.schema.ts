import { z } from "zod";

export const blockUsernameParamSchema = z.object({
  username: z.string().min(3).max(30),
});

export const listBlocksQuerySchema = z.object({
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const blockListItemSelect = {
  id: true,
  createdAt: true,
  blocked: {
    select: { id: true, username: true, displayName: true, profilePhotoUrl: true },
  },
} as const;