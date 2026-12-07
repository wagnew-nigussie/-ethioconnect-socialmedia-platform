import { hasItemsArray, isApiErrorShape } from "../guards";

type CurrencyCode = "ETB" | "USD" | "EUR";

interface MoneyLineItem {
  title: string;
  amount: number;
  currency: CurrencyCode;
}

interface InvoiceRecord {
  id: number;
  lines: MoneyLineItem[];
}

const isCurrencyCode = (value: unknown): value is CurrencyCode =>
  value === "ETB" || value === "USD" || value === "EUR";

const isMoneyLineItem = (value: unknown): value is MoneyLineItem => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as {
    title?: unknown;
    amount?: unknown;
    currency?: unknown;
  };
  return (
    typeof candidate.title === "string" &&
    candidate.title.trim().length > 0 &&
    typeof candidate.amount === "number" &&
    Number.isFinite(candidate.amount) &&
    candidate.amount > 0 &&
    isCurrencyCode(candidate.currency)
  );
};

const isInvoiceRecord = (value: unknown): value is InvoiceRecord => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { id?: unknown; lines?: unknown };
  return (
    typeof candidate.id === "number" &&
    Number.isInteger(candidate.id) &&
    candidate.id > 0 &&
    Array.isArray(candidate.lines) &&
    candidate.lines.every(isMoneyLineItem)
  );
};

const validInvoicesPayload: unknown = {
  items: [
    {
      id: 1,
      lines: [
        { title: "Hosting", amount: 1250.5, currency: "ETB" },
        { title: "Domain", amount: 12, currency: "USD" },
      ],
    },
    { id: 2, lines: [] },
  ],
};

const nonPositiveAmountPayload: unknown = {
  items: [
    {
      id: 1,
      lines: [{ title: "Refund", amount: 0, currency: "ETB" }],
    },
  ],
};

if (!hasItemsArray(validInvoicesPayload, isInvoiceRecord)) {
  throw new Error("Expected valid invoices with positive finite amounts and valid currencies to pass hasItemsArray");
}

if (hasItemsArray(nonPositiveAmountPayload, isInvoiceRecord)) {
  throw new Error("Expected zero amount line item to fail isInvoiceRecord");
}

if (isApiErrorShape({ lines: [{ title: "Hosting", amount: 100, currency: "ETB" }] })) {
  throw new Error("Expected lines payload without message string to fail isApiErrorShape");
}
