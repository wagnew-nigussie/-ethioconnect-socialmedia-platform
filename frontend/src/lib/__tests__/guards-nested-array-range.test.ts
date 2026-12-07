import { hasItemsArray, isApiErrorShape } from "../guards";

interface ScoreEntry {
  scorerHandle: string;
  points: number;
}

interface LeaderboardRound {
  id: number;
  entries: ScoreEntry[];
}

const isScoreEntry = (value: unknown): value is ScoreEntry => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { scorerHandle?: unknown; points?: unknown };
  return (
    typeof candidate.scorerHandle === "string" &&
    candidate.scorerHandle.trim().length >= 3 &&
    typeof candidate.points === "number" &&
    Number.isInteger(candidate.points) &&
    candidate.points >= 1 &&
    candidate.points <= 100
  );
};

const isLeaderboardRound = (value: unknown): value is LeaderboardRound => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { id?: unknown; entries?: unknown };
  return (
    typeof candidate.id === "number" &&
    Number.isInteger(candidate.id) &&
    candidate.id > 0 &&
    Array.isArray(candidate.entries) &&
    candidate.entries.every(isScoreEntry)
  );
};

const validRoundsPayload: unknown = {
  items: [
    {
      id: 1,
      entries: [
        { scorerHandle: "wagnew", points: 100 },
        { scorerHandle: "dev", points: 1 },
      ],
    },
    { id: 2, entries: [] },
  ],
};

const outOfRangePointsPayload: unknown = {
  items: [
    {
      id: 1,
      entries: [{ scorerHandle: "wagnew", points: 101 }],
    },
  ],
};

if (!hasItemsArray(validRoundsPayload, isLeaderboardRound)) {
  throw new Error("Expected valid leaderboard rounds within 1..100 range to pass hasItemsArray");
}

if (hasItemsArray(outOfRangePointsPayload, isLeaderboardRound)) {
  throw new Error("Expected points above 100 to fail isLeaderboardRound");
}

if (isApiErrorShape({ entries: [{ scorerHandle: "wagnew", points: 50 }] })) {
  throw new Error("Expected entries payload without message string to fail isApiErrorShape");
}
