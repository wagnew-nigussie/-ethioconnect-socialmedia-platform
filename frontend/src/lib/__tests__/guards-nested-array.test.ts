import { hasItemsArray, isApiErrorShape } from "../guards";

interface PostThread {
  id: number;
  tags: string[];
}

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((entry) => typeof entry === "string");

const isPostThread = (value: unknown): value is PostThread => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { id?: unknown; tags?: unknown };
  return (
    typeof candidate.id === "number" &&
    Number.isInteger(candidate.id) &&
    candidate.id > 0 &&
    isStringArray(candidate.tags)
  );
};

const validThreadsPayload: unknown = {
  items: [
    { id: 1, tags: ["ethiopia", "news"] },
    { id: 2, tags: [] },
  ],
};

const nonStringTagPayload: unknown = {
  items: [
    { id: 1, tags: ["ethiopia", 99] },
  ],
};

if (!hasItemsArray(validThreadsPayload, isPostThread)) {
  throw new Error("Expected valid post threads with string[] tags to pass hasItemsArray");
}

if (hasItemsArray(nonStringTagPayload, isPostThread)) {
  throw new Error("Expected numeric entry inside tags array to fail isPostThread");
}

if (isApiErrorShape({ tags: ["news"] })) {
  throw new Error("Expected tags object without message string to fail isApiErrorShape");
}
