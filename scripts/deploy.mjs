// Deploy or remove units, each with its own Terraform state and nothing else touched:
//   node scripts/deploy.mjs [--aws] [--remove | --cloudflare] [unit...]
// Without --aws it goes to the running local stack (scripts/local.mjs gives it the settings).
// With --cloudflare a UI is served from Cloudflare. All else, its row in the registry included, stays where it was.
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { AmplifyClient, CreateDeploymentCommand, GetJobCommand, StartDeploymentCommand } from "@aws-sdk/client-amplify";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DeleteCommand, DynamoDBDocumentClient, PutCommand } from "@aws-sdk/lib-dynamodb";
import { run } from "./run.mjs";
import { pickUnits } from "./units.mjs";

const args = process.argv.slice(2);
const aws = args.includes("--aws");
const removing = args.includes("--remove");
const cloudflare = args.includes("--cloudflare");
const names = args.filter((arg) => !arg.startsWith("--"));
if (removing && names.length === 0) stop("Name the units to remove");
if (aws && process.env.AWS_ENDPOINT_URL) stop("AWS_ENDPOINT_URL is set, so this would not go to AWS. Unset it first.");
if (!aws && !process.env.LOCAL_EDGE) stop("Use `task deploy`, while `task up` is running");
const units = pickUnits(names);
if (cloudflare && (removing || names.length === 0 || units.some(({ kind }) => kind !== "ui"))) stop("--cloudflare deploys UIs: name one or more, such as rota-ui");
const region = "us-east-1";

function stop(message) {
  console.error(message);
  process.exit(1);
}

/** Where the browser finds something locally. scripts/edge.mjs serves these names. */
const localUrl = (name) => (name === "portal" ? process.env.LOCAL_EDGE : process.env.LOCAL_EDGE.replace("//", `//${name}.`));

function terraform(unit, terraformArgs, options = {}) {
  const env = { ...process.env, AWS_REGION: region };
  if (!aws) {
    env.TF_DATA_DIR = resolve(".local/terraform", unit.name);
    env.TF_VAR_public_url = localUrl(unit.kind === "api" ? unit.name : unit.id);
    env.TF_VAR_issuer_host = new URL(process.env.AWS_ENDPOINT_URL).host;
  }
  return run("terraform", [`-chdir=${unit.dir}/infra`, ...terraformArgs], { env, ...options });
}
const stateOf = (unit) => (aws ? [] : [`-state=${resolve(".local/state", `${unit.name}.tfstate`)}`]);

async function init(unit) {
  if (!aws && existsSync(join(".local/terraform", unit.name, "providers"))) return;
  const override = `${unit.dir}/infra/backend_override.tf`;
  const bucket = aws && process.env.TF_STATE_BUCKET;
  if (bucket) writeFileSync(override, `terraform {\n  backend "s3" {\n    bucket       = "${bucket}"\n    key          = "portal-demo/${unit.name}.tfstate"\n    region       = "${region}"\n    use_lockfile = true\n  }\n}\n`);
  else if (aws) rmSync(override, { force: true });
  await terraform(unit, ["init", "-input=false", "-no-color", ...(bucket ? ["-reconfigure"] : [])]);
}

/** On AWS a person sees the plan and answers it. Locally, and in CI, it goes ahead. */
const unattended = !aws || Boolean(process.env.CI);
const apply = (unit, action) =>
  terraform(unit, [action, "-no-color", "-compact-warnings", ...stateOf(unit), ...(unattended ? ["-auto-approve", "-input=false"] : [])], { show: aws });

async function outputsOf(unit) {
  const outputs = JSON.parse(await terraform(unit, ["output", "-json", ...stateOf(unit)]));
  return Object.fromEntries(Object.entries(outputs).map(([name, { value }]) => [name, value]));
}

const build = (dir, env = {}) => run("npm", ["run", "build"], { cwd: dir, env: { ...process.env, ...env } });

/** Put a built UI where it is served from: Amplify Hosting, or the folder scripts/edge.mjs serves. */
async function upload(unit, dist, appId) {
  if (!aws) {
    const site = `.local/sites/${unit.id}`;
    rmSync(`${site}.new`, { recursive: true, force: true });
    cpSync(dist, `${site}.new`, { recursive: true });
    rmSync(site, { recursive: true, force: true });
    renameSync(`${site}.new`, site);
    return;
  }
  const files = new Map(
    readdirSync(dist, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name))
      .map((path) => [relative(dist, path).split(sep).join("/"), readFileSync(path)]),
  );
  const amplify = new AmplifyClient({ region });
  const app = { appId, branchName: "main" };
  const fileMap = Object.fromEntries([...files].map(([name, body]) => [name, createHash("md5").update(body).digest("hex")]));
  const { jobId, fileUploadUrls } = await amplify.send(new CreateDeploymentCommand({ ...app, fileMap }));
  for (const [name, url] of Object.entries(fileUploadUrls)) {
    const response = await fetch(url, { method: "PUT", body: files.get(name) });
    if (!response.ok) throw new Error(`Uploading ${name} failed: ${response.status}`);
  }
  await amplify.send(new StartDeploymentCommand({ ...app, jobId }));
  for (let i = 0; i < 90; i++) {
    const { job } = await amplify.send(new GetJobCommand({ ...app, jobId }));
    if (job.summary.status === "SUCCEED") return;
    if (["FAILED", "CANCELLED"].includes(job.summary.status)) break;
    await sleep(2000);
  }
  throw new Error(`The Amplify deployment of ${unit.name} did not succeed: look at the app in the Amplify console`);
}

/** Put a built UI on Cloudflare, as a Worker that has only static files. Resolves to its address. */
async function uploadToCloudflare(unit, dist, portalOrigin) {
  const dir = `.local/cloudflare/${unit.name}`;
  rmSync(dir, { recursive: true, force: true });
  cpSync(dist, `${dir}/site`, { recursive: true });
  // The same header modules/static-site gives Amplify Hosting. Cloudflare already has browsers check for a new version.
  writeFileSync(`${dir}/site/_headers`, `/*\n  Access-Control-Allow-Origin: ${portalOrigin}\n`);
  writeFileSync(`${dir}/package.json`, JSON.stringify({ name: `portal-demo-${unit.name}`, private: true })); // cf names the Worker after this
  const output = await run("npx", ["--yes", `cf@${process.env.CF_VERSION}`, "deploy", "site"], { cwd: dir, env: { ...process.env, NO_COLOR: "1" }, all: true });
  const [url] = output.match(/https:\/\/[\w.-]+\.workers\.dev/) ?? [];
  if (!url) throw new Error(`Cloudflare gave ${unit.name} no workers.dev address:\n${output}`);
  // A new Worker's address takes a moment to work everywhere.
  for (let i = 0; i < 60; i++) {
    const answer = await fetch(`${url}/remoteEntry.js`).catch(() => undefined);
    if (answer?.ok) return url;
    await sleep(2000);
  }
  throw new Error(`${url} does not answer yet. The portal still uses the previous one: try again in a minute`);
}

const registry = () => DynamoDBDocumentClient.from(new DynamoDBClient({ region }));

/** Tell scripts/edge.mjs where an API really is. A file each, so that parallel deployments cannot clash. */
const route = (name, target) => !aws && writeFileSync(`.local/routes/${name}`, target);

async function version() {
  if (process.env.UNIT_VERSION) return process.env.UNIT_VERSION;
  return (await run("git", ["rev-parse", "--short", "HEAD"]).catch(() => "local")).trim();
}

const deploy = {
  async portal(unit) {
    await build("portal/api");
    await apply(unit, "apply");
    const { api_url, user_pool_id, client_id, app_id, url } = await outputsOf(unit);
    route("registry-api", api_url);
    await build("portal/ui", {
      VITE_USER_POOL_ID: user_pool_id,
      VITE_CLIENT_ID: client_id,
      VITE_COGNITO_ENDPOINT: aws ? "" : localUrl("cognito"),
      VITE_REGISTRY_URL: aws ? api_url : localUrl("registry-api"),
    });
    await upload(unit, "portal/ui/dist", app_id);
    return url;
  },
  async api(unit) {
    await build(unit.dir);
    await apply(unit, "apply");
    const { api_url } = await outputsOf(unit);
    route(unit.name, api_url);
    return aws ? api_url : localUrl(unit.name);
  },
  async ui(unit) {
    await apply(unit, "apply");
    const { api_url, registry_table, portal_origin, app_id, url: amplifyUrl } = await outputsOf(unit);
    await build(unit.dir, { VITE_API_URL: api_url });
    const dist = `${unit.dir}/dist`;
    const url = cloudflare ? await uploadToCloudflare(unit, dist, portal_origin) : (await upload(unit, dist, app_id), amplifyUrl);
    // Last, so the portal never offers a UI that is not there yet. This is all it takes to appear in it.
    const about = JSON.parse(readFileSync(`${unit.dir}/portal.json`, "utf8"));
    const entry = { ...about, id: unit.id, entry: `${url}/remoteEntry.js`, version: await version(), deployed_at: new Date().toISOString() };
    await registry().send(new PutCommand({ TableName: registry_table, Item: entry }));
    return url;
  },
};

async function remove(unit) {
  if (unit.kind === "ui") {
    const { registry_table } = await outputsOf(unit);
    if (registry_table) await registry().send(new DeleteCommand({ TableName: registry_table, Key: { id: unit.id } }));
  }
  if (unit.kind !== "ui") await build(unit.packages[0]); // Terraform reads the built Lambda even to delete it
  await apply(unit, "destroy");
  if (!aws) rmSync(unit.kind === "api" ? `.local/routes/${unit.name}` : `.local/sites/${unit.id}`, { recursive: true, force: true });
  return "removed";
}

async function handle(unit) {
  const started = Date.now();
  const result = removing ? await remove(unit) : await deploy[unit.kind](unit);
  console.log(`${unit.name.padEnd(14)} ${result} (${Math.round((Date.now() - started) / 1000)}s)`);
}

try {
  if (!aws) for (const dir of ["routes", "sites", "state"]) mkdirSync(`.local/${dir}`, { recursive: true });
  await Promise.all(units.flatMap(({ packages }) => packages).filter((cwd) => !existsSync(`${cwd}/node_modules`)).map((cwd) => run("npm", ["ci"], { cwd })));
  // One at a time: they share a cache of providers, which Terraform does not lock.
  for (const unit of units) await init(unit);
  // The kinds in order, and the units of a kind together - except on AWS, where a person answers each plan.
  const kinds = removing ? ["ui", "api", "portal"] : ["portal", "api", "ui"];
  for (const kind of kinds) {
    const group = units.filter((unit) => unit.kind === kind);
    if (aws) for (const unit of group) await handle(unit);
    else await Promise.all(group.map(handle));
  }
} catch (error) {
  stop(error.message);
}
