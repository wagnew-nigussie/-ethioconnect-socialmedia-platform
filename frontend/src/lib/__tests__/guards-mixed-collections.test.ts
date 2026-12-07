import { hasItemsArray, isApiErrorShape } from "../guards";

interface UserSummary {
  id: number;
  username: string;
}

const isUserSummary = (value: unknown): value is UserSummary => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { id?: unknown; username?: unknown };
  return (
    typeof candidate.id === "number" &&
    Number.isInteger(candidate.id) &&
    candidate.id > 0 &&
    typeof candidate.username === "string" &&
    candidate.username.trim().length > 0
  );
};

const validUsersPayload: unknown = {
  items: [
    { id: 1, username: "abebe" },
    { id: 2, username: "selam" },
  ],
};

const mixedValidAndInvalidPayload: unknown = {
  items: [
    { id: 1, username: "abebe" },
    { id: 2, username: "" },
  ],
};

if (!hasItemsArray(validUsersPayload, isUserSummary)) {
  throw new Error("Expected valid user summary collection to pass hasItemsArray");
}

if (hasItemsArray(mixedValidAndInvalidPayload, isUserSummary)) {
  throw new Error("Expected collection with blank username to fail isUserSummary");
}

if (isApiErrorShape({ items: [{ id: 1, username: "abebe" }] })) {
  throw new Error("Expected list envelope without message string to fail isApiErrorShape");
}
