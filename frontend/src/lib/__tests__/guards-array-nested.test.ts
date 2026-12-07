import { hasItemsArray, isApiErrorShape } from "../guards";

interface TagItem {
  id: number;
  label: string;
}

const isTagItem = (value: unknown): value is TagItem => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { id?: unknown; label?: unknown };
  return (
    typeof candidate.id === "number" &&
    Number.isInteger(candidate.id) &&
    typeof candidate.label === "string" &&
    candidate.label.length > 0
  );
};

const validTagsPayload: unknown = {
  items: [
    { id: 1, label: "backend" },
    { id: 2, label: "rbac" },
  ],
};

const invalidTagsPayload: unknown = {
  items: [
    { id: 1, label: "backend" },
    { id: "2", label: "rbac" },
  ],
};

if (!hasItemsArray(validTagsPayload, isTagItem)) {
  throw new Error("Expected valid tag items payload to pass hasItemsArray");
}

if (hasItemsArray(invalidTagsPayload, isTagItem)) {
  throw new Error("Expected invalid tag items payload to fail hasItemsArray");
}

if (isApiErrorShape({ items: [] })) {
  throw new Error("Expected payload without message string to fail isApiErrorShape");
}
