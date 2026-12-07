import { z } from "zod";

export const feedQuerySchema = z.object({
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type FeedQuery = z.infer<typeof feedQuerySchema>;

export const feedItemSelect = {
  id: true,
  authorId: true,
  text: true,
  visibility: true,
  hashtags: true,
  isHidden: true,
  sharedFromPostId: true,
  createdAt: true,
  updatedAt: true,
  author: {
    select: {
      id: true,
      username: true,
      displayName: true,
      fullName: true,
      profilePhotoUrl: true,
    },
  },
  media: {
    select: { id: true, url: true, kind: true, width: true, height: true, order: true },
    orderBy: { order: "asc" as const },
  },
  sharedFrom: {
    select: {
      id: true,
      text: true,
      visibility: true,
      createdAt: true,
      deletedAt: true,
      isHidden: true,
      author: {
        select: {
          id: true,
          username: true,
          displayName: true,
          fullName: true,
          profilePhotoUrl: true,
        },
      },
      media: {
        select: { id: true, url: true, kind: true, width: true, height: true, order: true },
        orderBy: { order: "asc" as const },
      },
    },
  },
} as const;
