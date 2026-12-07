import { hasItemsArray, isApiErrorShape } from "../guards";

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

const nanPayload: unknown = { items: [Number.NaN] };
const infinityPayload: unknown = { items: [Number.POSITIVE_INFINITY] };
const numericStringPayload: unknown = { items: ["42"] };
const validNumbersPayload: unknown = { items: [0, -15.5, 42] };

if (!hasItemsArray(validNumbersPayload, isFiniteNumber)) {
  throw new Error("Expected finite numbers payload to pass hasItemsArray");
}

if (hasItemsArray(nanPayload, isFiniteNumber)) {
  throw new Error("Expected NaN element to fail isFiniteNumber");
}

if (hasItemsArray(infinityPayload, isFiniteNumber)) {
  throw new Error("Expected Infinity element to fail isFiniteNumber");
}

if (hasItemsArray(numericStringPayload, isFiniteNumber)) {
  throw new Error("Expected numeric string element to fail isFiniteNumber");
}

if (isApiErrorShape("error string")) {
  throw new Error("Expected plain error string to fail isApiErrorShape");
}
