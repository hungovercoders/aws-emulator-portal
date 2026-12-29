// Run a command with the settings of the local stack that `task up` started: node scripts/local.mjs <command...>
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

if (!existsSync(".local/stack.json")) {
  console.error("The local stack is not running. Start it with `task up`, in another terminal.");
  process.exit(1);
}
const env = { ...process.env };
for (const name of Object.keys(env)) if (name.startsWith("AWS_")) delete env[name];
Object.assign(env, JSON.parse(readFileSync(".local/stack.json", "utf8")));
const [command, ...args] = process.argv.slice(2);
process.exit(spawnSync(command, args, { env, stdio: "inherit" }).status ?? 1);
