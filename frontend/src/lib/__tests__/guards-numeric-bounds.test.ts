import { hasItemsArray, isApiErrorShape } from "../guards";

interface PaginationMeta {
  page: number;
  limit: number;
}

const isPositiveInt = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value > 0;

const isPaginationMeta = (value: unknown): value is PaginationMeta => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { page?: unknown; limit?: unknown };
  return (
    isPositiveInt(candidate.page) &&
    isPositiveInt(candidate.limit) &&
    candidate.limit <= 100
  );
};

const validPagesPayload: unknown = {
  items: [
    { page: 1, limit: 20 },
    { page: 2, limit: 100 },
  ],
};

const zeroPagePayload: unknown = {
  items: [{ page: 0, limit: 20 }],
};

const overLimitPayload: unknown = {
  items: [{ page: 1, limit: 101 }],
};

if (!hasItemsArray(validPagesPayload, isPaginationMeta)) {
  throw new Error("Expected valid pagination items to pass hasItemsArray");
}

if (hasItemsArray(zeroPagePayload, isPaginationMeta)) {
  throw new Error("Expected page 0 to fail isPaginationMeta");
}

if (hasItemsArray(overLimitPayload, isPaginationMeta)) {
  throw new Error("Expected limit greater than 100 to fail isPaginationMeta");
}

if (isApiErrorShape({ page: 1, limit: 20 })) {
  throw new Error("Expected pagination object without message string to fail isApiErrorShape");
}
