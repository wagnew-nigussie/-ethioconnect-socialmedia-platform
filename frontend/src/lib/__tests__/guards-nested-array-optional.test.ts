import { hasItemsArray, isApiErrorShape } from "../guards";

interface LinkPreview {
  url: string;
  title?: string;
}

interface FeedCardItem {
  id: number;
  previews: LinkPreview[];
}

const isLinkPreview = (value: unknown): value is LinkPreview => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { url?: unknown; title?: unknown };
  const validTitle =
    candidate.title === undefined ||
    (typeof candidate.title === "string" && candidate.title.trim().length > 0);
  return (
    typeof candidate.url === "string" &&
    candidate.url.trim().length > 0 &&
    validTitle
  );
};

const isFeedCardItem = (value: unknown): value is FeedCardItem => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { id?: unknown; previews?: unknown };
  return (
    typeof candidate.id === "number" &&
    Number.isInteger(candidate.id) &&
    candidate.id > 0 &&
    Array.isArray(candidate.previews) &&
    candidate.previews.every(isLinkPreview)
  );
};

const validCardsPayload: unknown = {
  items: [
    {
      id: 1,
      previews: [
        { url: "https://example.com" },
        { url: "https://example.org", title: "Example Org" },
      ],
    },
    { id: 2, previews: [] },
  ],
};

const nullPreviewTitlePayload: unknown = {
  items: [
    {
      id: 1,
      previews: [{ url: "https://example.com", title: null }],
    },
  ],
};

if (!hasItemsArray(validCardsPayload, isFeedCardItem)) {
  throw new Error("Expected valid feed cards with optional preview titles to pass hasItemsArray");
}

if (hasItemsArray(nullPreviewTitlePayload, isFeedCardItem)) {
  throw new Error("Expected null preview title to fail optional-string-only guard isFeedCardItem");
}

if (isApiErrorShape({ previews: [{ url: "https://example.com" }] })) {
  throw new Error("Expected previews payload without message string to fail isApiErrorShape");
}
