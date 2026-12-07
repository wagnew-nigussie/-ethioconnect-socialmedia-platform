import { hasItemsArray, isApiErrorShape } from "../guards";

interface CommunityProfile {
  id: number;
  location: {
    region: {
      code: string;
    };
  };
}

const isCommunityProfile = (value: unknown): value is CommunityProfile => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { id?: unknown; location?: unknown };
  if (typeof candidate.id !== "number" || !Number.isInteger(candidate.id) || candidate.id <= 0) {
    return false;
  }
  if (typeof candidate.location !== "object" || candidate.location === null) return false;
  const location = candidate.location as { region?: unknown };
  if (typeof location.region !== "object" || location.region === null) return false;
  const region = location.region as { code?: unknown };
  return typeof region.code === "string" && region.code.trim().length > 0;
};

const validProfilesPayload: unknown = {
  items: [
    { id: 1, location: { region: { code: "AMH" } } },
    { id: 2, location: { region: { code: "TIG" } } },
  ],
};

const missingRegionCodePayload: unknown = {
  items: [
    { id: 1, location: { region: { code: "" } } },
  ],
};

if (!hasItemsArray(validProfilesPayload, isCommunityProfile)) {
  throw new Error("Expected valid nested region profiles to pass hasItemsArray");
}

if (hasItemsArray(missingRegionCodePayload, isCommunityProfile)) {
  throw new Error("Expected empty nested region code to fail isCommunityProfile");
}

if (isApiErrorShape({ location: { region: { code: "AMH" } } })) {
  throw new Error("Expected nested location object without message string to fail isApiErrorShape");
}
