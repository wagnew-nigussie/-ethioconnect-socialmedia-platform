import { hasItemsArray, isApiErrorShape } from "../guards";

type ActivityKind =
  | { kind: "comment"; body: string }
  | { kind: "upvote"; weight: number };

interface ActivityFeedItem {
  id: number;
  activities: ActivityKind[];
}

const isActivityKind = (value: unknown): value is ActivityKind => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { kind?: unknown; body?: unknown; weight?: unknown };
  if (candidate.kind === "comment") {
    return typeof candidate.body === "string" && candidate.body.trim().length > 0;
  }
  if (candidate.kind === "upvote") {
    return (
      typeof candidate.weight === "number" &&
      Number.isInteger(candidate.weight) &&
      candidate.weight > 0
    );
  }
  return false;
};

const isActivityFeedItem = (value: unknown): value is ActivityFeedItem => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { id?: unknown; activities?: unknown };
  return (
    typeof candidate.id === "number" &&
    Number.isInteger(candidate.id) &&
    candidate.id > 0 &&
    Array.isArray(candidate.activities) &&
    candidate.activities.every(isActivityKind)
  );
};

const validActivityPayload: unknown = {
  items: [
    {
      id: 1,
      activities: [
        { kind: "comment", body: "Looks solid" },
        { kind: "upvote", weight: 2 },
      ],
    },
    { id: 2, activities: [] },
  ],
};

const invalidActivityKindPayload: unknown = {
  items: [
    {
      id: 1,
      activities: [{ kind: "bookmark", targetId: 9 }],
    },
  ],
};

if (!hasItemsArray(validActivityPayload, isActivityFeedItem)) {
  throw new Error("Expected valid union activities to pass hasItemsArray");
}

if (hasItemsArray(invalidActivityKindPayload, isActivityFeedItem)) {
  throw new Error("Expected unknown activity kind to fail isActivityFeedItem");
}

if (isApiErrorShape({ activities: [{ kind: "upvote", weight: 1 }] })) {
  throw new Error("Expected activities payload without message string to fail isApiErrorShape");
}
