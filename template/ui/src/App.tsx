import { useEffect, useState, type FormEvent } from "react";
import type { PortalProps } from "../../../../contract/index.ts";
import { add, list, remove, type Item } from "./api";
import "./app.css";

export default function App({ getToken }: PortalProps) {
  const [items, setItems] = useState<Item[]>();
  const [error, setError] = useState<string>();

  async function attempt(action: () => Promise<void>) {
    try {
      setError(undefined);
      await action();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Something went wrong");
    }
  }

  useEffect(() => {
    void attempt(async () => setItems(await list(getToken)));
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    void attempt(async () => {
      const item = await add(getToken, { text: String(data.get("text")) });
      setItems((current = []) => [item, ...current]);
      form.reset();
    });
  }

  return (
    <section className="__id__">
      <h1>__Title__</h1>
      {/* Not before the list is here, which would otherwise replace what was just added. */}
      {items && (
        <form onSubmit={submit}>
          <label>Text <input name="text" required maxLength={100} /></label>
          <button>Add</button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {items?.length === 0 && <p>Nothing here yet.</p>}
      <ul>
        {items?.map((item) => (
          <li key={item.id}>
            <span>{item.text}</span>
            <button
              aria-label={`Remove ${item.text}`}
              onClick={() => void attempt(async () => {
                await remove(getToken, item.id);
                setItems((current = []) => current.filter(({ id }) => id !== item.id));
              })}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
