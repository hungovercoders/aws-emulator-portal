// Type checks and unit tests for the named units, or for all: node scripts/check.mjs [unit...]
import { existsSync } from "node:fs";
import { run } from "./run.mjs";
import { pickUnits } from "./units.mjs";

const units = pickUnits(process.argv.slice(2));
const results = await Promise.allSettled([
  run("node", ["--test", "contract/index.test.ts"]),
  run("terraform", ["fmt", "-check", "-recursive", "-diff"]),
  ...units.flatMap(({ packages }) => packages).map(async (cwd) => {
    if (!existsSync(`${cwd}/node_modules`)) await run("npm", ["ci"], { cwd });
    await run("npm", ["run", "check"], { cwd });
  }),
]);
const failures = results.filter(({ status }) => status === "rejected");
for (const { reason } of failures) console.error(reason.message);
if (failures.length > 0) process.exit(1);
console.log(`Checked ${units.map(({ name }) => name).join(", ")}`);
