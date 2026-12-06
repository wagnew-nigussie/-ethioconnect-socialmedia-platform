import { z } from "zod";

const HASHTAG = /^[A-Za-z0-9_]+$/;
const USERNAME = /^[A-Za-z][A-Za-z0-9_]*$/;

export const mediaItemSchema = z.object({
  url: z.string().url().max(2000),
  kind: z.enum(["image", "video"]),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
});

export const createPostSchema = z
  .object({
    text: z.string().max(5000).optional(),
    hashtags: z
      .array(z.string().min(1).max(50).regex(HASHTAG, "Hashtags may contain only letters, digits, and underscores"))
      .max(10)
      .optional(),
    mentions: z
      .array(z.string().min(3).max(30).regex(USERNAME, "Invalid username"))
      .max(10)
      .optional(),
    visibility: z.enum(["PUBLIC", "FOLLOWERS", "PRIVATE"]).optional(),
    media: z.array(mediaItemSchema).max(10).optional(),
  })
  .refine(
    (v) =>
      (v.text && v.text.trim().length > 0) ||
      (v.media && v.media.length > 0),
    { message: "Post must contain text or media" },
  )
  .refine(
    (v) => {
      if (!v.media) return true;
      const images = v.media.filter((m) => m.kind === "image").length;
      const videos = v.media.filter((m) => m.kind === "video").length;
      return videos <= 1 && images <= 10 && (videos === 0 || images === 0);
    },
    { message: "Up to 10 images OR 1 video (not both)" },
  );

export type CreatePostInput = z.infer<typeof createPostSchema>;

export const postPublicSelect = {
  id: true,
  authorId: true,
  text: true,
  visibility: true,
  hashtags: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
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
} as const;
export const updatePostSchema = z
  .object({
    text: z.string().max(5000).optional(),
    hashtags: z
      .array(z.string().min(1).max(50).regex(HASHTAG, "Hashtags may contain only letters, digits, and underscores"))
      .max(10)
      .optional(),
  })
  .refine((v) => v.text !== undefined || v.hashtags !== undefined, {
    message: "Nothing to update",
  });

export type UpdatePostInput = z.infer<typeof updatePostSchema>;

export const postIdParamSchema = z.object({
  id: z.string().min(1),
});