import { hasItemsArray, isApiErrorShape } from "../guards";

interface RetryPolicy {
  maxAttempts: number;
  backoffMs: number;
  retryable: boolean;
}

interface WebhookSubscription {
  id: number;
  policies: RetryPolicy[];
}

const isRetryPolicy = (value: unknown): value is RetryPolicy => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as {
    maxAttempts?: unknown;
    backoffMs?: unknown;
    retryable?: unknown;
  };
  return (
    typeof candidate.maxAttempts === "number" &&
    Number.isInteger(candidate.maxAttempts) &&
    candidate.maxAttempts >= 1 &&
    candidate.maxAttempts <= 10 &&
    typeof candidate.backoffMs === "number" &&
    Number.isInteger(candidate.backoffMs) &&
    candidate.backoffMs >= 0 &&
    typeof candidate.retryable === "boolean"
  );
};

const isWebhookSubscription = (value: unknown): value is WebhookSubscription => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { id?: unknown; policies?: unknown };
  return (
    typeof candidate.id === "number" &&
    Number.isInteger(candidate.id) &&
    candidate.id > 0 &&
    Array.isArray(candidate.policies) &&
    candidate.policies.every(isRetryPolicy)
  );
};

const validSubscriptionsPayload: unknown = {
  items: [
    {
      id: 1,
      policies: [
        { maxAttempts: 3, backoffMs: 500, retryable: true },
        { maxAttempts: 1, backoffMs: 0, retryable: false },
      ],
    },
    { id: 2, policies: [] },
  ],
};

const excessAttemptsPayload: unknown = {
  items: [
    {
      id: 1,
      policies: [{ maxAttempts: 11, backoffMs: 500, retryable: true }],
    },
  ],
};

if (!hasItemsArray(validSubscriptionsPayload, isWebhookSubscription)) {
  throw new Error("Expected valid webhook retry policies within 1..10 attempts to pass hasItemsArray");
}

if (hasItemsArray(excessAttemptsPayload, isWebhookSubscription)) {
  throw new Error("Expected maxAttempts > 10 to fail isWebhookSubscription");
}

if (isApiErrorShape({ policies: [{ maxAttempts: 2, backoffMs: 250, retryable: true }] })) {
  throw new Error("Expected policies payload without message string to fail isApiErrorShape");
}
