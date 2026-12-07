import { prisma } from "../db/prisma.ts";
import { logger } from "../shared/logger.ts";

export async function expireOldStories(): Promise<number> {
  const now = new Date();
  const res = await prisma.story.updateMany({
    where: {
      deletedAt: null,
      expiresAt: { lte: now },
    },
    data: {
      deletedAt: now,
    },
  });
  return res.count;
}

export function startStoryExpiryJob(intervalMs = 5 * 60 * 1000): NodeJS.Timeout {
  const timer = setInterval(() => {
    void expireOldStories().catch((err) => {
      logger.error("Story expiry job failed", { error: err instanceof Error ? err.message : String(err) });
    });
  }, intervalMs);
  timer.unref();
  return timer;
}
