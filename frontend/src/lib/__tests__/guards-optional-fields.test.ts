import { hasItemsArray, isApiErrorShape } from "../guards";

interface ProfileBioEntry {
  id: number;
  bio?: string;
}

const isProfileBioEntry = (value: unknown): value is ProfileBioEntry => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { id?: unknown; bio?: unknown };
  const validBio =
    candidate.bio === undefined ||
    (typeof candidate.bio === "string" && candidate.bio.trim().length > 0);
  return (
    typeof candidate.id === "number" &&
    Number.isInteger(candidate.id) &&
    candidate.id > 0 &&
    validBio
  );
};

const validBioProfilesPayload: unknown = {
  items: [
    { id: 1 },
    { id: 2, bio: undefined },
    { id: 3, bio: "Software engineer in Gondar" },
  ],
};

const nullBioPayload: unknown = {
  items: [
    { id: 1, bio: null },
  ],
};

if (!hasItemsArray(validBioProfilesPayload, isProfileBioEntry)) {
  throw new Error("Expected profiles with omitted, undefined, or non-empty bio to pass hasItemsArray");
}

if (hasItemsArray(nullBioPayload, isProfileBioEntry)) {
  throw new Error("Expected null bio to fail optional-string-only guard isProfileBioEntry");
}

if (isApiErrorShape({ bio: "Software engineer" })) {
  throw new Error("Expected bio object without message string to fail isApiErrorShape");
}
