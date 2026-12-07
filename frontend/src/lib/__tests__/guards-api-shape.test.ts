import { hasItemsArray, isApiErrorShape } from "../guards";

const validErrorWithStatus: unknown = { message: "Forbidden", status: 403 };
const validErrorWithoutStatus: unknown = { message: "Network timeout" };
const nonNumericStatusErr: unknown = { message: "Bad request", status: "400" };
const missingMessageErr: unknown = { status: 400 };

if (!isApiErrorShape(validErrorWithStatus) || !isApiErrorShape(validErrorWithoutStatus)) {
  throw new Error("Expected valid error shapes to pass isApiErrorShape");
}

if (!isApiErrorShape(nonNumericStatusErr)) {
  throw new Error("Expected object with string message to pass current isApiErrorShape");
}

if (isApiErrorShape(missingMessageErr)) {
  throw new Error("Expected object without message string to fail isApiErrorShape");
}

const isUserId = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v > 0;
const validIdsPayload: unknown = { items: [1, 2, 3] };
const invalidIdsPayload: unknown = { items: [1, 0, -2] };

if (!hasItemsArray(validIdsPayload, isUserId) || hasItemsArray(invalidIdsPayload, isUserId)) {
  throw new Error("Expected positive integer ID guard check on items array");
}
