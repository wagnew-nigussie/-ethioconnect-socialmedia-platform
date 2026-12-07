import { hasItemsArray, isApiErrorShape } from "../guards";

interface AuditEntry {
  title: string;
  recordedAt: string;
}

interface ReleaseSchedule {
  id: number;
  milestones: AuditEntry[];
}

const isAuditIsoDate = (value: unknown): value is string =>
  typeof value === "string" && !Number.isNaN(Date.parse(value));

const isAuditEntry = (value: unknown): value is AuditEntry => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { title?: unknown; recordedAt?: unknown };
  return (
    typeof candidate.title === "string" &&
    candidate.title.trim().length > 0 &&
    isAuditIsoDate(candidate.recordedAt)
  );
};

const isReleaseSchedule = (value: unknown): value is ReleaseSchedule => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { id?: unknown; milestones?: unknown };
  return (
    typeof candidate.id === "number" &&
    Number.isInteger(candidate.id) &&
    candidate.id > 0 &&
    Array.isArray(candidate.milestones) &&
    candidate.milestones.every(isAuditEntry)
  );
};

const validReleaseSchedulePayload: unknown = {
  items: [
    {
      id: 1,
      milestones: [{ title: "Kickoff", recordedAt: "2026-12-07T15:29:00.000+03:00" }],
    },
    { id: 2, milestones: [] },
  ],
};

const invalidReleaseDatePayload: unknown = {
  items: [
    {
      id: 1,
      milestones: [{ title: "Kickoff", recordedAt: "invalid-date" }],
    },
  ],
};

if (!hasItemsArray(validReleaseSchedulePayload, isReleaseSchedule)) {
  throw new Error("Expected valid timelines with ISO milestone timestamps to pass hasItemsArray");
}

if (hasItemsArray(invalidReleaseDatePayload, isReleaseSchedule)) {
  throw new Error("Expected invalid milestone timestamp to fail isReleaseSchedule");
}

if (isApiErrorShape({ milestones: [{ title: "Kickoff", recordedAt: "2026-12-07" }] })) {
  throw new Error("Expected milestones payload without message string to fail isApiErrorShape");
}