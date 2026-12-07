import { hasItemsArray, isApiErrorShape } from "../guards";

interface LabelChip {
  id: number;
  label: string;
}

const isLabelChip = (value: unknown): value is LabelChip => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { id?: unknown; label?: unknown };
  return (
    typeof candidate.id === "number" &&
    Number.isInteger(candidate.id) &&
    typeof candidate.label === "string" &&
    candidate.label.length > 0
  );
};

const validLabelChipsPayload: unknown = {
  items: [
    { id: 1, label: "backend" },
    { id: 2, label: "rbac" },
  ],
};

const invalidLabelChipPayload: unknown = {
  items: [
    { id: 1, label: "backend" },
    { id: "2", label: "rbac" },
  ],
};

if (!hasItemsArray(validLabelChipsPayload, isLabelChip)) {
  throw new Error("Expected valid tag items payload to pass hasItemsArray");
}

if (hasItemsArray(invalidLabelChipPayload, isLabelChip)) {
  throw new Error("Expected invalid tag items payload to fail hasItemsArray");
}

if (isApiErrorShape({ items: [] })) {
  throw new Error("Expected payload without message string to fail isApiErrorShape");
}
