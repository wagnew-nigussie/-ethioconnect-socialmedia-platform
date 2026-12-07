import { hasItemsArray, isApiErrorShape } from "../guards";

const validErrorEnvelope: unknown = {
  message: "Validation failed",
  code: "VALIDATION_ERROR",
};

const emptyMessageEnvelope: unknown = {
  message: "",
};

const nullObject: unknown = null;

if (!isApiErrorShape(validErrorEnvelope)) {
  throw new Error("Expected error payload with message string to pass isApiErrorShape");
}

if (isApiErrorShape(nullObject)) {
  throw new Error("Expected null value to fail isApiErrorShape");
}

if (hasItemsArray(validErrorEnvelope, (v): v is string => typeof v === "string")) {
  throw new Error("Expected error envelope without items array to fail hasItemsArray");
}

if (typeof emptyMessageEnvelope !== "object" || emptyMessageEnvelope === null) {
  throw new Error("Expected emptyMessageEnvelope to be a non-null object");
}
