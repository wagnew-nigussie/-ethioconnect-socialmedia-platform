import { hasItemsArray, isApiErrorShape } from "../guards";

interface ContactEndpoint {
  address: string;
  verified: boolean;
}

interface OrgDirectoryEntry {
  id: number;
  contacts: ContactEndpoint[];
}

const isEmailAddress = (value: unknown): value is string =>
  typeof value === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

const isContactEndpoint = (value: unknown): value is ContactEndpoint => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { address?: unknown; verified?: unknown };
  return isEmailAddress(candidate.address) && typeof candidate.verified === "boolean";
};

const isOrgDirectoryEntry = (value: unknown): value is OrgDirectoryEntry => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { id?: unknown; contacts?: unknown };
  return (
    typeof candidate.id === "number" &&
    Number.isInteger(candidate.id) &&
    candidate.id > 0 &&
    Array.isArray(candidate.contacts) &&
    candidate.contacts.every(isContactEndpoint)
  );
};

const validDirectoryPayload: unknown = {
  items: [
    {
      id: 1,
      contacts: [
        { address: "team@ethioconnect.et", verified: true },
        { address: "alerts@ethioconnect.et", verified: false },
      ],
    },
    { id: 2, contacts: [] },
  ],
};

const malformedEmailPayload: unknown = {
  items: [
    {
      id: 1,
      contacts: [{ address: "not-an-email", verified: true }],
    },
  ],
};

if (!hasItemsArray(validDirectoryPayload, isOrgDirectoryEntry)) {
  throw new Error("Expected valid directory contacts with valid emails to pass hasItemsArray");
}

if (hasItemsArray(malformedEmailPayload, isOrgDirectoryEntry)) {
  throw new Error("Expected malformed email address to fail isOrgDirectoryEntry");
}

if (isApiErrorShape({ contacts: [{ address: "team@ethioconnect.et", verified: true }] })) {
  throw new Error("Expected contacts payload without message string to fail isApiErrorShape");
}
