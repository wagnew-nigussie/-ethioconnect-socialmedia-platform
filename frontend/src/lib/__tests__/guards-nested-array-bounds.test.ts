import { hasItemsArray, isApiErrorShape } from "../guards";

interface PollOption {
  label: string;
  votes: number;
  isCorrect: boolean;
}

interface PollQuestionItem {
  id: number;
  options: PollOption[];
}

const isPollOption = (value: unknown): value is PollOption => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { label?: unknown; votes?: unknown; isCorrect?: unknown };
  return (
    typeof candidate.label === "string" &&
    candidate.label.trim().length > 0 &&
    typeof candidate.votes === "number" &&
    Number.isInteger(candidate.votes) &&
    candidate.votes >= 0 &&
    typeof candidate.isCorrect === "boolean"
  );
};

const isPollQuestionItem = (value: unknown): value is PollQuestionItem => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { id?: unknown; options?: unknown };
  return (
    typeof candidate.id === "number" &&
    Number.isInteger(candidate.id) &&
    candidate.id > 0 &&
    Array.isArray(candidate.options) &&
    candidate.options.every(isPollOption)
  );
};

const validPollsPayload: unknown = {
  items: [
    {
      id: 1,
      options: [
        { label: "Option A", votes: 0, isCorrect: false },
        { label: "Option B", votes: 14, isCorrect: true },
      ],
    },
    { id: 2, options: [] },
  ],
};

const floatVotesPayload: unknown = {
  items: [
    {
      id: 1,
      options: [{ label: "Option A", votes: 1.5, isCorrect: false }],
    },
  ],
};

if (!hasItemsArray(validPollsPayload, isPollQuestionItem)) {
  throw new Error("Expected valid poll questions with non-negative integer votes to pass hasItemsArray");
}

if (hasItemsArray(floatVotesPayload, isPollQuestionItem)) {
  throw new Error("Expected non-integer vote count to fail isPollQuestionItem");
}

if (isApiErrorShape({ options: [{ label: "Option A", votes: 1, isCorrect: true }] })) {
  throw new Error("Expected options payload without message string to fail isApiErrorShape");
}
