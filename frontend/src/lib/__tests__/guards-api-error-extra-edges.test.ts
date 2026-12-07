import { hasItemsArray, isApiErrorShape } from "../guards";

interface AuditEvent {
  eventId: string;
  actorId: number;
}

const isAuditEvent = (value: unknown): value is AuditEvent => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { eventId?: unknown; actorId?: unknown };
  return (
    typeof candidate.eventId === "string" &&
    candidate.eventId.trim().length > 0 &&
    typeof candidate.actorId === "number" &&
    Number.isInteger(candidate.actorId) &&
    candidate.actorId > 0
  );
};

const nullErrorPayload: unknown = { message: null, status: 400 };
const undefinedItemsPayload: unknown = { items: undefined };
const validEventsPayload: unknown = {
  items: [{ eventId: "evt_01", actorId: 7 }],
};

if (isApiErrorShape(nullErrorPayload)) {
  throw new Error("Expected null error message to fail isApiErrorShape");
}

if (hasItemsArray(undefinedItemsPayload, isAuditEvent)) {
  throw new Error("Expected undefined items property to fail hasItemsArray");
}

if (!hasItemsArray(validEventsPayload, isAuditEvent)) {
  throw new Error("Expected valid audit events payload to pass hasItemsArray");
}
