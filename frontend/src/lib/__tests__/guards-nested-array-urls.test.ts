import { hasItemsArray, isApiErrorShape } from "../guards";

interface ReferenceLink {
  label: string;
  href: string;
}

interface ResourceCollection {
  id: number;
  links: ReferenceLink[];
}

const isHttpUrl = (value: unknown): value is string => {
  if (typeof value !== "string") return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
};

const isReferenceLink = (value: unknown): value is ReferenceLink => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { label?: unknown; href?: unknown };
  return (
    typeof candidate.label === "string" &&
    candidate.label.trim().length > 0 &&
    isHttpUrl(candidate.href)
  );
};

const isResourceCollection = (value: unknown): value is ResourceCollection => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { id?: unknown; links?: unknown };
  return (
    typeof candidate.id === "number" &&
    Number.isInteger(candidate.id) &&
    candidate.id > 0 &&
    Array.isArray(candidate.links) &&
    candidate.links.every(isReferenceLink)
  );
};

const validCollectionsPayload: unknown = {
  items: [
    {
      id: 1,
      links: [
        { label: "Docs", href: "https://example.com/docs" },
        { label: "Local", href: "http://localhost:3000/health" },
      ],
    },
    { id: 2, links: [] },
  ],
};

const javascriptUriPayload: unknown = {
  items: [
    {
      id: 1,
      links: [{ label: "Bad", href: "javascript:alert(1)" }],
    },
  ],
};

if (!hasItemsArray(validCollectionsPayload, isResourceCollection)) {
  throw new Error("Expected valid http/https links to pass hasItemsArray");
}

if (hasItemsArray(javascriptUriPayload, isResourceCollection)) {
  throw new Error("Expected javascript: URI to fail isResourceCollection");
}

if (isApiErrorShape({ links: [{ label: "Docs", href: "https://example.com" }] })) {
  throw new Error("Expected links payload without message string to fail isApiErrorShape");
}
