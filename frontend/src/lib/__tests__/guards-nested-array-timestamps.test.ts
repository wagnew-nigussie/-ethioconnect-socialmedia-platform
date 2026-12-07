import { hasItemsArray, isApiErrorShape } from "../guards";

interface MilestoneLog {
  title: string;
  recordedAt: string;
}

interface ProjectTimeline {
  id: number;
  milestones: MilestoneLog[];
}

const isIsoTimestamp = (value: unknown): value is string =>
  typeof value === "string" && !Number.isNaN(Date.parse(value));

const isMilestoneLog = (value: unknown): value is MilestoneLog => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { title?: unknown; recordedAt?: unknown };
  return (
    typeof candidate.title === "string" &&
    candidate.title.trim().length > 0 &&
    isIsoTimestamp(candidate.recordedAt)
  );
};

const isProjectTimeline = (value: unknown): value is ProjectTimeline => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { id?: unknown; milestones?: unknown };
  return (
    typeof candidate.id === "number" &&
    Number.isInteger(candidate.id) &&
    candidate.id > 0 &&
    Array.isArray(candidate.milestones) &&
    candidate.milestones.every(isMilestoneLog)
  );
};

const validTimelinesPayload: unknown = {
  items: [
    {
      id: 1,
      milestones: [{ title: "Kickoff", recordedAt: "2026-12-07T15:29:00.000+03:00" }],
    },
    { id: 2, milestones: [] },
  ],
};

const invalidMilestoneDatePayload: unknown = {
  items: [
    {
      id: 1,
      milestones: [{ title: "Kickoff", recordedAt: "invalid-date" }],
    },
  ],
};

if (!hasItemsArray(validTimelinesPayload, isProjectTimeline)) {
  throw new Error("Expected valid timelines with ISO milestone timestamps to pass hasItemsArray");
}

if (hasItemsArray(invalidMilestoneDatePayload, isProjectTimeline)) {
  throw new Error("Expected invalid milestone timestamp to fail isProjectTimeline");
}

if (isApiErrorShape({ milestones: [{ title: "Kickoff", recordedAt: "2026-12-07" }] })) {
  throw new Error("Expected milestones payload without message string to fail isApiErrorShape");
}
