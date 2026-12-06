import { z } from "zod";

export const createCommentSchema = z.object({
  text: z.string().min(1).max(1000),
  parentId: z.string().min(1).optional(),
});

export type CreateCommentInput = z.infer<typeof createCommentSchema>;

export const commentParamSchema = z.object({ id: z.string().min(1) });

export const postParamSchema = z.object({ id: z.string().min(1) });

export const listCommentsQuerySchema = z.object({
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const commentPublicSelect = {
  id: true,
  postId: true,
  authorId: true,
  parentId: true,
  text: true,
  createdAt: true,
  deletedAt: true,
  author: {
    select: {
      id: true,
      username: true,
      displayName: true,
      profilePhotoUrl: true,
    },
  },
} as const;