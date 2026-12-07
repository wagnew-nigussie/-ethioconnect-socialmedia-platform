import { hasItemsArray, isApiErrorShape } from "../guards";

interface ReactionSummary {
  emoji: string;
  count: number;
}

interface FeedPostItem {
  id: number;
  reactions: ReactionSummary[];
}

const isReactionSummary = (value: unknown): value is ReactionSummary => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { emoji?: unknown; count?: unknown };
  return (
    typeof candidate.emoji === "string" &&
    candidate.emoji.trim().length > 0 &&
    typeof candidate.count === "number" &&
    Number.isInteger(candidate.count) &&
    candidate.count >= 0
  );
};

const isFeedPostItem = (value: unknown): value is FeedPostItem => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { id?: unknown; reactions?: unknown };
  return (
    typeof candidate.id === "number" &&
    Number.isInteger(candidate.id) &&
    candidate.id > 0 &&
    Array.isArray(candidate.reactions) &&
    candidate.reactions.every(isReactionSummary)
  );
};

const validFeedPayload: unknown = {
  items: [
    { id: 10, reactions: [{ emoji: "👍", count: 3 }, { emoji: "❤️", count: 0 }] },
    { id: 11, reactions: [] },
  ],
};

const negativeReactionPayload: unknown = {
  items: [
    { id: 10, reactions: [{ emoji: "👍", count: -1 }] },
  ],
};

if (!hasItemsArray(validFeedPayload, isFeedPostItem)) {
  throw new Error("Expected valid feed items with reaction arrays to pass hasItemsArray");
}

if (hasItemsArray(negativeReactionPayload, isFeedPostItem)) {
  throw new Error("Expected negative reaction count to fail isFeedPostItem");
}

if (isApiErrorShape({ reactions: [{ emoji: "👍", count: 2 }] })) {
  throw new Error("Expected reactions payload without message string to fail isApiErrorShape");
}
