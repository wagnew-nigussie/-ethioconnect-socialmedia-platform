import { hasItemsArray, isApiErrorShape } from "../guards";

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

const emptyItemsPayload: unknown = { items: [] };
const whitespaceOnlyItemPayload: unknown = { items: ["   "] };
const nonArrayItemsPayload: unknown = { items: "not-an-array" };
const missingItemsPayload: unknown = {};

if (!hasItemsArray(emptyItemsPayload, isNonEmptyString)) {
  throw new Error("Expected empty items array to pass hasItemsArray");
}

if (hasItemsArray(whitespaceOnlyItemPayload, isNonEmptyString)) {
  throw new Error("Expected whitespace-only string element to fail isNonEmptyString");
}

if (hasItemsArray(nonArrayItemsPayload, isNonEmptyString)) {
  throw new Error("Expected non-array items property to fail hasItemsArray");
}

if (hasItemsArray(missingItemsPayload, isNonEmptyString)) {
  throw new Error("Expected missing items property to fail hasItemsArray");
}

if (isApiErrorShape(emptyItemsPayload)) {
  throw new Error("Expected { items: [] } without message string to fail isApiErrorShape");
}
