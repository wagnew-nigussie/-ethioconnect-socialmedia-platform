import { hasItemsArray, isApiErrorShape } from "../guards";

type SyncStatus = "pending" | "synced" | "failed";

interface SyncRecord {
  id: number;
  status: SyncStatus;
}

const isSyncStatus = (value: unknown): value is SyncStatus =>
  value === "pending" || value === "synced" || value === "failed";

const isSyncRecord = (value: unknown): value is SyncRecord => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { id?: unknown; status?: unknown };
  return (
    typeof candidate.id === "number" &&
    Number.isInteger(candidate.id) &&
    candidate.id > 0 &&
    isSyncStatus(candidate.status)
  );
};

const validSyncPayload: unknown = {
  items: [
    { id: 1, status: "pending" },
    { id: 2, status: "synced" },
    { id: 3, status: "failed" },
  ],
};

const invalidStatusPayload: unknown = {
  items: [
    { id: 1, status: "unknown" },
  ],
};

if (!hasItemsArray(validSyncPayload, isSyncRecord)) {
  throw new Error("Expected valid sync records payload to pass hasItemsArray");
}

if (hasItemsArray(invalidStatusPayload, isSyncRecord)) {
  throw new Error("Expected unknown sync status to fail isSyncRecord");
}

if (isApiErrorShape({ status: "failed" })) {
  throw new Error("Expected sync status object without message string to fail isApiErrorShape");
}
