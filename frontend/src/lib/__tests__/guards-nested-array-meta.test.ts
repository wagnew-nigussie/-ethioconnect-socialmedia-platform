import { hasItemsArray, isApiErrorShape } from "../guards";

interface MetaPair {
  key: string;
  value: string;
}

interface ConfigProfileRecord {
  id: number;
  meta: MetaPair[];
}

const isMetaPair = (value: unknown): value is MetaPair => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { key?: unknown; value?: unknown };
  return (
    typeof candidate.key === "string" &&
    candidate.key.trim().length > 0 &&
    typeof candidate.value === "string" &&
    candidate.value.trim().length > 0
  );
};

const isConfigProfileRecord = (value: unknown): value is ConfigProfileRecord => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { id?: unknown; meta?: unknown };
  return (
    typeof candidate.id === "number" &&
    Number.isInteger(candidate.id) &&
    candidate.id > 0 &&
    Array.isArray(candidate.meta) &&
    candidate.meta.every(isMetaPair)
  );
};

const validConfigsPayload: unknown = {
  items: [
    {
      id: 1,
      meta: [
        { key: "region", value: "et-north" },
        { key: "mode", value: "strict" },
      ],
    },
    { id: 2, meta: [] },
  ],
};

const emptyMetaValuePayload: unknown = {
  items: [
    {
      id: 1,
      meta: [{ key: "region", value: "   " }],
    },
  ],
};

if (!hasItemsArray(validConfigsPayload, isConfigProfileRecord)) {
  throw new Error("Expected valid config profiles with non-empty meta key/value pairs to pass hasItemsArray");
}

if (hasItemsArray(emptyMetaValuePayload, isConfigProfileRecord)) {
  throw new Error("Expected whitespace-only meta value to fail isConfigProfileRecord");
}

if (isApiErrorShape({ meta: [{ key: "region", value: "et-north" }] })) {
  throw new Error("Expected meta payload without message string to fail isApiErrorShape");
}
