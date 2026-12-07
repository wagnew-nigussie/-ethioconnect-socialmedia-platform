import { hasItemsArray, isApiErrorShape } from "../guards";

interface SessionEntry {
  id: number;
  active: boolean;
}

const isSessionEntry = (value: unknown): value is SessionEntry => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { id?: unknown; active?: unknown };
  return (
    typeof candidate.id === "number" &&
    Number.isInteger(candidate.id) &&
    candidate.id > 0 &&
    typeof candidate.active === "boolean"
  );
};

if (!isApiErrorShape({ message: "Unauthorized request" })) {
  throw new Error("Expected valid error object with message string to pass isApiErrorShape");
}

if (!isApiErrorShape({ message: "" })) {
  throw new Error("Expected empty string message to match current isApiErrorShape string check");
}

if (!isApiErrorShape({ message: "   " })) {
  throw new Error("Expected whitespace string message to match current isApiErrorShape string check");
}

if (isApiErrorShape({ message: 500 })) {
  throw new Error("Expected numeric error message to fail isApiErrorShape");
}

if (isApiErrorShape(null)) {
  throw new Error("Expected null payload to fail isApiErrorShape");
}

if (hasItemsArray({ message: "Unauthorized request" }, isSessionEntry)) {
  throw new Error("Expected API error object without items array to fail hasItemsArray");
}
