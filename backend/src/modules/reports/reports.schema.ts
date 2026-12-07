import { z } from "zod";

export const TARGET_TYPES = [
  "post",
  "comment",
  "profile",
  "message",
  "media",
  "reel",
  "audio_track",
  "story",
  "group",
  "live_stream",
] as const;

export const REASONS = [
  "spam",
  "harassment",
  "violence",
  "sexual",
  "misinformation",
  "copyright",
  "other",
] as const;

export const createReportSchema = z.object({
  targetType: z.enum(TARGET_TYPES),
  targetId: z.string().min(1),
  reason: z.enum(REASONS),
  details: z.string().max(500).optional(),
});

export type CreateReportInput = z.infer<typeof createReportSchema>;

export const listReportsQuerySchema = z.object({
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const reportListItemSelect = {
  id: true,
  targetType: true,
  targetId: true,
  reason: true,
  details: true,
  status: true,
  notes: true,
  appealedAt: true,
  appealStatus: true,
  createdAt: true,
} as const;
