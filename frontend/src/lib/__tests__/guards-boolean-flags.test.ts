import { hasItemsArray, isApiErrorShape } from "../guards";

interface FeatureFlag {
  key: string;
  enabled: boolean;
}

const isFeatureFlag = (value: unknown): value is FeatureFlag => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { key?: unknown; enabled?: unknown };
  return typeof candidate.key === "string" && candidate.key.length > 0 && typeof candidate.enabled === "boolean";
};

const validFlagsPayload: unknown = {
  items: [
    { key: "feed_v2", enabled: true },
    { key: "audit_export", enabled: false },
  ],
};

const invalidFlagsPayload: unknown = {
  items: [
    { key: "feed_v2", enabled: "true" },
  ],
};

if (!hasItemsArray(validFlagsPayload, isFeatureFlag)) {
  throw new Error("Expected valid feature flags payload to pass hasItemsArray");
}

if (hasItemsArray(invalidFlagsPayload, isFeatureFlag)) {
  throw new Error("Expected non-boolean enabled flag to fail hasItemsArray");
}

if (isApiErrorShape({ enabled: true })) {
  throw new Error("Expected object without message string to fail isApiErrorShape");
}
