import { hasItemsArray, isApiErrorShape } from "./guards";

const validErr: unknown = { message: "Unauthorized", status: 401 };
const invalidErr: unknown = { status: 401 };

if (!isApiErrorShape(validErr) || isApiErrorShape(invalidErr)) {
  throw new Error("isApiErrorShape assertion failed");
}

const isString = (v: unknown): v is string => typeof v === "string";
const validList: unknown = { items: ["a", "b"] };
const invalidList: unknown = { items: ["a", 123] };

if (!hasItemsArray(validList, isString) || hasItemsArray(invalidList, isString)) {
  throw new Error("hasItemsArray assertion failed");
}
