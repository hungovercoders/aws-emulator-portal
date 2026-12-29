export interface NewItem {
  beer: string;
  rating: number;
}

/** An item from a request body, or why it is not one. */
export function parseItem(body: string | undefined): { item: NewItem } | { error: string } {
  let value: unknown;
  try {
    value = JSON.parse(body ?? "");
  } catch {
    return { error: "The body must be JSON" };
  }
  const { beer, rating } = (value ?? {}) as Record<string, unknown>;
  if (typeof beer !== "string" || beer.trim() === "" || beer.length > 100) return { error: "beer must be 1 to 100 characters" };
  if (typeof rating !== "number" || !Number.isInteger(rating) || rating < 1 || rating > 5) return { error: "rating must be a whole number from 1 to 5" };
  return { item: { beer: beer.trim(), rating } };
}
