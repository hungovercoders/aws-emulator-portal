import { Component, Suspense, useEffect, useState, type ReactNode } from "react";
import { fetchUserAttributes } from "aws-amplify/auth";
import { getToken } from "./auth";
import { loadApps, type App } from "./registry";

/** Keeps one product's failure inside its own space. */
class Contained extends Component<{ title: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return <p role="alert">{this.props.title} is not available right now. The rest of the portal still works.</p>;
  }
}

const currentId = () => window.location.hash.replace(/^#\/?/, "");

export function Portal({ fallbackEmail = "", onSignOut }: { fallbackEmail?: string; onSignOut: () => void }) {
  const [apps, setApps] = useState<App[]>();
  const [email, setEmail] = useState(fallbackEmail);
  const [error, setError] = useState<string>();
  const [id, setId] = useState(currentId);

  useEffect(() => {
    const follow = () => setId(currentId());
    window.addEventListener("hashchange", follow);
    loadApps().then(setApps, (cause: Error) => setError(cause.message));
    fetchUserAttributes().then((attributes) => setEmail(attributes.email ?? ""), () => {});
    return () => window.removeEventListener("hashchange", follow);
  }, []);

  const open = apps?.find((app) => app.id === id);

  return (
    <div className="portal">
      <header>
        <a className="portal-name" href="#/">Pub portal</a>
        <nav aria-label="Products">
          {apps?.map((app) => (
            <a key={app.id} href={`#/${app.id}`} aria-current={app.id === id ? "page" : undefined}>
              {app.icon} {app.title}
            </a>
          ))}
        </nav>
        <span className="portal-user">{email}</span>
        <button onClick={onSignOut}>Sign out</button>
      </header>

      <main>
        {error && <p role="alert">The list of products could not be loaded: {error}</p>}
        {!apps && !error && <p>Loading your products…</p>}
        {apps?.length === 0 && <p>You do not have any products yet.</p>}
        {open ? (
          <Contained key={open.id} title={open.title}>
            <Suspense fallback={<p>Opening {open.title}…</p>}>
              <open.Component getToken={() => getToken()} user={{ email }} />
            </Suspense>
          </Contained>
        ) : (
          <ul className="portal-cards">
            {apps?.map((app) => (
              <li key={app.id}>
                <a href={`#/${app.id}`}>
                  <span className="portal-icon" aria-hidden="true">{app.icon}</span>
                  <strong>{app.title}</strong>
                  <span>{app.description}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </main>

      {open && (
        <footer>
          {open.title} UI, version {open.version}, deployed {new Date(open.deployed_at).toLocaleString()} from {new URL(open.entry).host}
        </footer>
      )}
    </div>
  );
}
