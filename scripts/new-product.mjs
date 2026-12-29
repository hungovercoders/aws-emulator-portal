// Start a product from template/: node scripts/new-product.mjs <id> [Title]
import { cpSync, existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [id, title = id && id[0].toUpperCase() + id.slice(1), items = "items"] = process.argv.slice(2);
if (!/^[a-z][a-z0-9]{1,19}$/.test(id ?? "") || id === "portal" || id === "cognito" || id === "registry") {
  console.error("Usage: task new -- <id> [Title]. The id is 2 to 20 lowercase letters and digits, and not portal, cognito or registry.");
  process.exit(1);
}
const product = join("products", id);
if (existsSync(product)) {
  console.error(`${product} already exists`);
  process.exit(1);
}

const generated = /(^|\/)(node_modules|dist|\.terraform)(\/|$)/;
cpSync("template", product, { recursive: true, filter: (path) => !generated.test(path) });
for (const entry of readdirSync(product, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const file = join(entry.parentPath, entry.name);
  writeFileSync(file, readFileSync(file, "utf8").replaceAll("__id__", id).replaceAll("__Title__", title).replaceAll("__items__", items));
}
for (const part of ["api", "ui"]) renameSync(join(product, part, "workflow.yml"), `.github/workflows/${id}-${part}.yml`);
console.log(`Made ${product}. Next:\n  task deploy -- ${id}-api ${id}-ui\n  task grant -- alex@example.com ${id}`);
