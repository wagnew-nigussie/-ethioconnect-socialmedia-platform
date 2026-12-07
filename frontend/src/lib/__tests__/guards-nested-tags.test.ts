import { hasItemsArray, isApiErrorShape } from "../guards";

interface PostWithTags {
  id: number;
  tags: string[];
}

const isPostWithTags = (value: unknown): value is PostWithTags => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { id?: unknown; tags?: unknown };
  if (typeof candidate.id !== "number" || !Number.isInteger(candidate.id) || candidate.id <= 0) {
    return false;
  }
  if (!Array.isArray(candidate.tags)) return false;
  return candidate.tags.every((tag) => typeof tag === "string" && tag.trim().length > 0);
};

const validPostsPayload: unknown = {
  items: [
    { id: 1, tags: ["ethiopia", "community"] },
    { id: 2, tags: [] },
  ],
};

const invalidNestedTagPayload: unknown = {
  items: [
    { id: 1, tags: ["ethiopia", 123] },
  ],
};

if (!hasItemsArray(validPostsPayload, isPostWithTags)) {
  throw new Error("Expected valid posts with tags payload to pass hasItemsArray");
}

if (hasItemsArray(invalidNestedTagPayload, isPostWithTags)) {
  throw new Error("Expected numeric tag inside nested tags array to fail isPostWithTags");
}

if (isApiErrorShape({ tags: ["ethiopia"] })) {
  throw new Error("Expected tags object without message string to fail isApiErrorShape");
}
