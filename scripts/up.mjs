// Start a fresh AWS Emulator, deploy every unit to it and add two people:
//   node scripts/up.mjs                 stay up until Ctrl-C (task up)
//   node scripts/up.mjs -- <command>    run a command against it, then stop
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { get } from "node:https";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { startEdge } from "./edge.mjs";

const separator = process.argv.indexOf("--");
const command = separator === -1 ? [] : process.argv.slice(separator + 1);
const port = Number(process.env.EMULATOR_PORT ?? 9297);
const edgePort = Number(process.env.PORT ?? 8080);
// The emulator serves each HTTP API on a port of its own; keep those where Docker can publish them.
const apiPorts = `${port + 1}-${port + 20}`;
const home = join(homedir(), ".aws", "emulator");
const files = join(home, String(port));
const ca = join(files, "ca.pem");
const docker = process.env.EMULATOR_DOCKER === "1" || process.platform !== "linux";
const container = `aws-emulator-${port}`;
const stackFile = ".local/stack.json";

let emulator;
let running;
function stop(code) {
  running?.kill("SIGTERM");
  if (process.env.LOCAL_EDGE) process.exit(code); // the first process stops the emulator
  if (docker) spawnSync("docker", ["rm", "-f", container], { stdio: "ignore" });
  else emulator?.kill("SIGTERM");
  rmSync(stackFile, { force: true });
  process.exit(code);
}
process.on("SIGINT", () => stop(130));
process.on("SIGTERM", () => stop(143));

function fail(message) {
  console.error(message);
  stop(1);
}

const healthy = () =>
  new Promise((done) => {
    if (!existsSync(ca)) return done(false);
    get({ host: "127.0.0.1", port, path: "/__admin/health", ca: readFileSync(ca), timeout: 2000 }, (res) => done(res.resume().statusCode === 200))
      .on("timeout", function () { this.destroy(); })
      .on("error", () => done(false));
  });

async function startEmulator() {
  if (await healthy()) fail(`An emulator is already on port ${port}. Stop it, or set EMULATOR_PORT to run beside it.`);
  mkdirSync(files, { recursive: true });
  const log = openSync(".local/emulator.log", "w");
  const options = ["-p", String(port), "-t", "off"];
  const [bin, args] = docker
    ? ["docker", ["run", "--rm", "--name", container, "--memory=2g", "--memory-swap=2g",
        "--user", `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`,
        "-p", `127.0.0.1:${port}:${port}`, "-p", `127.0.0.1:${apiPorts}:${apiPorts}`,
        "-e", `EMULATOR_LISTENER_PORT_RANGE=${apiPorts}`, "-e", "HOME=/home/emulator", "-v", `${files}:/home/emulator/.aws/emulator/${port}`,
        `aws-emulator:${process.env.EMULATOR_VERSION}`, ...options]]
    : [".tools/aws-emulator/opt/aws-emulator/bin/aws-emulator", options];
  let exited = false;
  emulator = spawn(bin, args, { stdio: ["ignore", log, log], env: { ...process.env, EMULATOR_LISTENER_PORT_RANGE: apiPorts } });
  emulator.on("error", () => (exited = true)).on("exit", () => (exited = true));
  for (let i = 0; i < 120 && !exited; i++) {
    if (await healthy()) return;
    await sleep(500);
  }
  fail("AWS Emulator did not start: see .local/emulator.log. Have you run `task install`?");
}

// Only the emulator's own credentials: real ones must never be used here.
function emulatorEnv() {
  const env = { ...process.env };
  for (const name of Object.keys(env)) if (name.startsWith("AWS_")) delete env[name];
  const local = "127.0.0.1,localhost";
  // Trust the emulator as well as whatever this machine already trusts, such as a company proxy.
  const trusted = resolve(".local/ca.pem");
  const existing = process.env.NODE_EXTRA_CA_CERTS;
  writeFileSync(trusted, [existing, ca].filter((path) => path && existsSync(path)).map((path) => readFileSync(path, "utf8")).join("\n"));
  return Object.assign(env, {
    AWS_ENDPOINT_URL: `https://127.0.0.1:${port}`,
    AWS_SHARED_CREDENTIALS_FILE: join(files, "emulator_credentials"),
    AWS_CONFIG_FILE: join(files, "config"),
    AWS_CA_BUNDLE: ca,
    NODE_EXTRA_CA_CERTS: trusted,
    AWS_REGION: "us-east-1",
    AWS_EC2_METADATA_DISABLED: "true",
    NO_PROXY: env.NO_PROXY ? `${env.NO_PROXY},${local}` : local,
  });
}

/** Not spawnSync: the edge server lives in this process and has to keep answering. */
const run = (...args) =>
  new Promise((done) => spawn(process.execPath, args, { stdio: "inherit" }).on("exit", (code) => (code === 0 ? done() : fail(`${args[0]} failed`))));

// Node reads this only as it starts, and the emulator makes its certificate when it starts,
// so the part that talks to the emulator runs as a second process.
if (!process.env.LOCAL_EDGE) {
  mkdirSync(".local", { recursive: true });
  for (const leftover of ["routes", "sites", "state", "stack.json"]) rmSync(join(".local", leftover), { recursive: true, force: true });
  console.log(`Starting AWS Emulator${docker ? " in Docker" : ""} on port ${port}`);
  await startEmulator();
  const cache = resolve(".local/providers");
  mkdirSync(cache, { recursive: true });
  const env = { ...emulatorEnv(), LOCAL_EDGE: `http://localhost:${edgePort}`, TF_PLUGIN_CACHE_DIR: cache };
  running = spawn(process.execPath, process.argv.slice(1), { env, stdio: "inherit" });
  running.on("exit", (code) => stop(code ?? 1));
} else {
  await startEdge(edgePort, process.env.AWS_ENDPOINT_URL).catch((error) => fail(`Port ${edgePort} cannot be used (${error.code}). Set PORT to another.`));
  const settings = Object.entries(process.env).filter(([name]) => /^(AWS_|NODE_EXTRA|NO_PROXY|LOCAL_EDGE|TF_PLUGIN)/.test(name));
  writeFileSync(stackFile, JSON.stringify(Object.fromEntries(settings), null, 2));
  await work();
}

async function work() {
  const started = Date.now();
  console.log("Deploying each unit");
  await run("scripts/deploy.mjs");
  await run("scripts/users.mjs", "add", "alex@example.com", "Hungover-Coder-1", "cellar", "tasting", "rota");
  await run("scripts/users.mjs", "add", "sam@example.com", "Hungover-Coder-1", "tasting");
  console.log(`\nReady in ${Math.round((Date.now() - started) / 1000)}s: ${process.env.LOCAL_EDGE}
  alex@example.com / Hungover-Coder-1   all three products
  sam@example.com  / Hungover-Coder-1   Tasting only`);
  if (command.length === 0) return console.log("\nCtrl-C stops it. In another terminal: task deploy -- cellar-ui");
  running = spawn(command[0], command.slice(1), { stdio: "inherit" });
  running.on("error", (error) => fail(error.message));
  running.on("exit", (code) => stop(code ?? 1));
}
