export interface ApiErrorShape {
  message: string;
  status?: number;
}

export function isApiErrorShape(value: unknown): value is ApiErrorShape {
  return typeof value === "object" && value !== null && "message" in value && typeof (value as { message: unknown }).message === "string";
}

export function hasItemsArray<T>(value: unknown, itemGuard: (item: unknown) => item is T): value is { items: T[] } {
  return typeof value === "object" && value !== null && "items" in value && Array.isArray((value as { items: unknown }).items) && (value as { items: unknown[] }).items.every(itemGuard);
}
