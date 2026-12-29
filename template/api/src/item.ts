export interface NewItem {
  text: string;
}

/** An item from a request body, or why it is not one. */
export function parseItem(body: string | undefined): { item: NewItem } | { error: string } {
  let value: unknown;
  try {
    value = JSON.parse(body ?? "");
  } catch {
    return { error: "The body must be JSON" };
  }
  const { text } = (value ?? {}) as Record<string, unknown>;
  if (typeof text !== "string" || text.trim() === "" || text.length > 100) return { error: "text must be 1 to 100 characters" };
  return { item: { text: text.trim() } };
}
