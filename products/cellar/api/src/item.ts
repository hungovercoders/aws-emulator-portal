export interface NewItem {
  beer: string;
  kegs: number;
}

/** An item from a request body, or why it is not one. */
export function parseItem(body: string | undefined): { item: NewItem } | { error: string } {
  let value: unknown;
  try {
    value = JSON.parse(body ?? "");
  } catch {
    return { error: "The body must be JSON" };
  }
  const { beer, kegs } = (value ?? {}) as Record<string, unknown>;
  if (typeof beer !== "string" || beer.trim() === "" || beer.length > 100) return { error: "beer must be 1 to 100 characters" };
  if (typeof kegs !== "number" || !Number.isInteger(kegs) || kegs < 0 || kegs > 99) return { error: "kegs must be a whole number from 0 to 99" };
  return { item: { beer: beer.trim(), kegs } };
}
