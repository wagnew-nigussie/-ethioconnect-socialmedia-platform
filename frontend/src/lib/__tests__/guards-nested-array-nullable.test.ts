import { hasItemsArray, isApiErrorShape } from "../guards";

interface AttachmentRef {
  url: string;
  caption: string | null;
}

interface MessageThreadItem {
  id: number;
  attachments: AttachmentRef[];
}

const isAttachmentRef = (value: unknown): value is AttachmentRef => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { url?: unknown; caption?: unknown };
  const validCaption =
    candidate.caption === null || typeof candidate.caption === "string";
  return (
    typeof candidate.url === "string" &&
    candidate.url.trim().length > 0 &&
    validCaption
  );
};

const isMessageThreadItem = (value: unknown): value is MessageThreadItem => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { id?: unknown; attachments?: unknown };
  return (
    typeof candidate.id === "number" &&
    Number.isInteger(candidate.id) &&
    candidate.id > 0 &&
    Array.isArray(candidate.attachments) &&
    candidate.attachments.every(isAttachmentRef)
  );
};

const validAttachmentThreadsPayload: unknown = {
  items: [
    {
      id: 1,
      attachments: [
        { url: "https://example.com/1.png", caption: null },
        { url: "https://example.com/2.png", caption: "Diagram" },
      ],
    },
    { id: 2, attachments: [] },
  ],
};

const undefinedCaptionPayload: unknown = {
  items: [
    {
      id: 1,
      attachments: [{ url: "https://example.com/1.png", caption: undefined }],
    },
  ],
};

if (!hasItemsArray(validAttachmentThreadsPayload, isMessageThreadItem)) {
  throw new Error("Expected valid message threads with nullable attachment captions to pass hasItemsArray");
}

if (hasItemsArray(undefinedCaptionPayload, isMessageThreadItem)) {
  throw new Error("Expected undefined attachment caption to fail isMessageThreadItem");
}

if (isApiErrorShape({ attachments: [{ url: "https://example.com/1.png", caption: null }] })) {
  throw new Error("Expected attachments payload without message string to fail isApiErrorShape");
}
