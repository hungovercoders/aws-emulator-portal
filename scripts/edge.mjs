// Stands in for the public internet on this machine: one address, a name for each thing.
//   localhost            the portal            cognito.localhost        Cognito
//   cellar.localhost     the Cellar UI         cellar-api.localhost     the Cellar API
// Each name is an origin of its own, as on AWS, so the browser's cross-origin rules really apply.
// The emulator's certificate is self-signed; NODE_EXTRA_CA_CERTS makes this process trust it.
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { request } from "node:https";
import { extname, join, normalize } from "node:path";

const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" };

function proxy(req, res, target, headers = {}) {
  const { hostname, port, host } = new URL(target);
  const upstream = request({ hostname, port, path: req.url, method: req.method, headers: { ...req.headers, host } }, (answer) => {
    res.writeHead(answer.statusCode, { ...answer.headers, ...headers });
    answer.pipe(res);
  });
  upstream.on("error", () => (res.headersSent ? res.destroy() : res.writeHead(502).end("The emulator did not answer")));
  req.pipe(upstream);
}

/**
 * The emulator refuses sign-in calls from a page on another origin, so that no website you visit can
 * reach it. The portal is on another origin here, as on AWS, so let the portal through, and only the portal.
 */
function cognito(req, res, emulator, portal) {
  if (req.headers.origin !== portal) return res.writeHead(403).end("Only the portal may call this");
  const cors = { "access-control-allow-origin": portal, "access-control-allow-headers": "*", "access-control-allow-methods": "POST" };
  if (req.method === "OPTIONS") return res.writeHead(204, cors).end();
  for (const name of Object.keys(req.headers)) if (name === "origin" || name === "referer" || name.startsWith("sec-")) delete req.headers[name];
  proxy(req, res, emulator, cors);
}

function site(req, res, name, portal) {
  const path = decodeURIComponent(new URL(req.url, portal).pathname);
  const file = join(".local/sites", name, normalize(path === "/" ? "/index.html" : path));
  if (!file.startsWith(join(".local/sites", name)) || !existsSync(file) || !statSync(file).isFile()) return res.writeHead(404).end("Not found");
  // The same header modules/static-site gives Amplify Hosting.
  res.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream", "cache-control": "no-cache", ...(name !== "portal" && { "access-control-allow-origin": portal }) });
  res.end(readFileSync(file));
}

export function startEdge(port, emulator) {
  const portal = `http://localhost:${port}`;
  const server = createServer((req, res) => {
    try {
      const name = (req.headers.host ?? "").split(":")[0].replace(/\.?localhost$/, "") || "portal";
      if (!/^[a-z0-9-]+$/.test(name)) return res.writeHead(404).end("Not found");
      if (name === "cognito") return cognito(req, res, emulator, portal);
      const route = `.local/routes/${name}`;
      if (existsSync(route)) return proxy(req, res, readFileSync(route, "utf8"));
      site(req, res, name, portal);
    } catch {
      res.writeHead(400).end("Bad request");
    }
  });
  return new Promise((resolve, reject) => server.on("error", reject).listen(port, "127.0.0.1", () => resolve(portal)));
}
