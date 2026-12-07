import { hasItemsArray, isApiErrorShape } from "../guards";

interface ProgressMetric {
  label: string;
  completionPct: number;
  isFinal: boolean;
}

interface MilestoneBundle {
  id: number;
  metrics: ProgressMetric[];
}

const isPercentageValue = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100;

const isProgressMetric = (value: unknown): value is ProgressMetric => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as {
    label?: unknown;
    completionPct?: unknown;
    isFinal?: unknown;
  };
  return (
    typeof candidate.label === "string" &&
    candidate.label.trim().length > 0 &&
    isPercentageValue(candidate.completionPct) &&
    typeof candidate.isFinal === "boolean"
  );
};

const isMilestoneBundle = (value: unknown): value is MilestoneBundle => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { id?: unknown; metrics?: unknown };
  return (
    typeof candidate.id === "number" &&
    Number.isInteger(candidate.id) &&
    candidate.id > 0 &&
    Array.isArray(candidate.metrics) &&
    candidate.metrics.every(isProgressMetric)
  );
};

const validBundlesPayload: unknown = {
  items: [
    {
      id: 1,
      metrics: [
        { label: "Unit Tests", completionPct: 100, isFinal: true },
        { label: "E2E Suite", completionPct: 0, isFinal: false },
      ],
    },
    { id: 2, metrics: [] },
  ],
};

const invalidPctPayload: unknown = {
  items: [
    {
      id: 1,
      metrics: [{ label: "Overflow", completionPct: 100.5, isFinal: false }],
    },
  ],
};

if (!hasItemsArray(validBundlesPayload, isMilestoneBundle)) {
  throw new Error("Expected valid milestone metrics within 0..100% to pass hasItemsArray");
}

if (hasItemsArray(invalidPctPayload, isMilestoneBundle)) {
  throw new Error("Expected percentage > 100 to fail isMilestoneBundle");
}

if (isApiErrorShape({ metrics: [{ label: "Unit Tests", completionPct: 80, isFinal: false }] })) {
  throw new Error("Expected metrics payload without message string to fail isApiErrorShape");
}
