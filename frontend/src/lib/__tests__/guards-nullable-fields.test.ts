import { hasItemsArray, isApiErrorShape } from "../guards";

interface UserAvatarRecord {
  id: number;
  avatarUrl: string | null;
}

const isUserAvatarRecord = (value: unknown): value is UserAvatarRecord => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { id?: unknown; avatarUrl?: unknown };
  const validAvatar =
    candidate.avatarUrl === null ||
    (typeof candidate.avatarUrl === "string" && candidate.avatarUrl.trim().length > 0);
  return (
    typeof candidate.id === "number" &&
    Number.isInteger(candidate.id) &&
    candidate.id > 0 &&
    validAvatar
  );
};

const validAvatarsPayload: unknown = {
  items: [
    { id: 1, avatarUrl: null },
    { id: 2, avatarUrl: "https://example.com/avatar.png" },
  ],
};

const undefinedAvatarPayload: unknown = {
  items: [
    { id: 1, avatarUrl: undefined },
  ],
};

if (!hasItemsArray(validAvatarsPayload, isUserAvatarRecord)) {
  throw new Error("Expected valid avatar records with null and URL strings to pass hasItemsArray");
}

if (hasItemsArray(undefinedAvatarPayload, isUserAvatarRecord)) {
  throw new Error("Expected undefined avatarUrl to fail strict nullable guard isUserAvatarRecord");
}

if (isApiErrorShape({ avatarUrl: null })) {
  throw new Error("Expected avatar object without message string to fail isApiErrorShape");
}
