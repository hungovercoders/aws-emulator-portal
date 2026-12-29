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
      const item = await add(getToken, { beer: String(data.get("beer")), kegs: Number(data.get("kegs")) });
      setItems((current = []) => [item, ...current]);
      form.reset();
    });
  }

  return (
    <section className="cellar">
      <h1>Cellar</h1>
      {/* Not before the list is here, which would otherwise replace what was just added. */}
      {items && (
        <form onSubmit={submit}>
          <label>Beer <input name="beer" required maxLength={100} /></label>
          <label>Kegs <input name="kegs" type="number" required min={0} max={99} defaultValue={1} /></label>
          <button>Add</button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {items?.length === 0 && <p>The cellar is empty.</p>}
      <ul>
        {items?.map((item) => (
          <li key={item.id}>
            <span><strong>{item.beer}</strong> {item.kegs} {item.kegs === 1 ? "keg" : "kegs"}</span>
            <button
              aria-label={`Remove ${item.beer}`}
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
