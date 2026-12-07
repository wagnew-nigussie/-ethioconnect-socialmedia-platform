import { hasItemsArray, isApiErrorShape } from "../guards";

interface ChannelSettings {
  id: number;
  permissions: {
    canPost: boolean;
  };
}

const isChannelSettings = (value: unknown): value is ChannelSettings => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { id?: unknown; permissions?: unknown };
  if (typeof candidate.id !== "number" || !Number.isInteger(candidate.id) || candidate.id <= 0) {
    return false;
  }
  if (typeof candidate.permissions !== "object" || candidate.permissions === null) return false;
  const permissions = candidate.permissions as { canPost?: unknown };
  return typeof permissions.canPost === "boolean";
};

const validChannelsPayload: unknown = {
  items: [
    { id: 1, permissions: { canPost: true } },
    { id: 2, permissions: { canPost: false } },
  ],
};

const invalidBooleanPayload: unknown = {
  items: [
    { id: 1, permissions: { canPost: "true" } },
  ],
};

if (!hasItemsArray(validChannelsPayload, isChannelSettings)) {
  throw new Error("Expected valid channel settings payload to pass hasItemsArray");
}

if (hasItemsArray(invalidBooleanPayload, isChannelSettings)) {
  throw new Error("Expected string boolean inside nested permissions to fail isChannelSettings");
}

if (isApiErrorShape({ permissions: { canPost: false } })) {
  throw new Error("Expected channel permissions object without message string to fail isApiErrorShape");
}
