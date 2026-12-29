export interface NewItem {
  person: string;
  day: string;
}

function isDate(text: string): boolean {
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text) && text.length === 10;
}

/** An item from a request body, or why it is not one. */
export function parseItem(body: string | undefined): { item: NewItem } | { error: string } {
  let value: unknown;
  try {
    value = JSON.parse(body ?? "");
  } catch {
    return { error: "The body must be JSON" };
  }
  const { person, day } = (value ?? {}) as Record<string, unknown>;
  if (typeof person !== "string" || person.trim() === "" || person.length > 100) return { error: "person must be 1 to 100 characters" };
  if (typeof day !== "string" || !isDate(day)) return { error: "day must be a date like 2027-01-01" };
  return { item: { person: person.trim(), day } };
}
