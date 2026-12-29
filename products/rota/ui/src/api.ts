export interface Item {
  id: string;
  person: string;
  day: string;
  created_at: string;
}

export type GetToken = () => Promise<string>;

async function call(getToken: GetToken, method: string, path: string, body?: unknown): Promise<Response> {
  const response = await fetch(import.meta.env.VITE_API_URL + path, {
    method,
    headers: { authorization: `Bearer ${await getToken()}`, ...(body !== undefined && { "content-type": "application/json" }) },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(((await response.json().catch(() => ({}))) as { message?: string }).message ?? `The API answered ${response.status}`);
  return response;
}

export const list = async (getToken: GetToken) => ((await (await call(getToken, "GET", "/shifts")).json()) as { items: Item[] }).items;
export const add = async (getToken: GetToken, item: Omit<Item, "id" | "created_at">) => (await (await call(getToken, "POST", "/shifts", item)).json()) as Item;
export const remove = async (getToken: GetToken, id: string) => void (await call(getToken, "DELETE", `/shifts/${encodeURIComponent(id)}`));
