import { hasItemsArray, isApiErrorShape } from "../guards";

const nonObject: unknown = null;
const primitiveValue: unknown = "unauthorized";
const emptyItemsObj: unknown = { items: [] };
const mixedItemsObj: unknown = { items: ["ok", 42] };

const isTrimmedText = (v: unknown): v is string =>
  typeof v === "string" && v.trim().length > 0;

if (isApiErrorShape(nonObject) || isApiErrorShape(primitiveValue)) {
  throw new Error("Expected non-object values to fail isApiErrorShape");
}

if (!hasItemsArray(emptyItemsObj, isTrimmedText)) {
  throw new Error("Expected empty items array to pass hasItemsArray");
}

if (hasItemsArray(mixedItemsObj, isTrimmedText)) {
  throw new Error("Expected mixed items array to fail isTrimmedText guard");
}
