// The deployables: the portal, and an API and a UI for each folder in products/.
import { existsSync, readdirSync } from "node:fs";

export function allUnits() {
  const products = readdirSync("products", { withFileTypes: true }).filter((entry) => entry.isDirectory()).map(({ name }) => name).sort();
  const parts = (kind) => products.filter((id) => existsSync(`products/${id}/${kind}/infra`)).map((id) => ({ name: `${id}-${kind}`, kind, id, dir: `products/${id}/${kind}`, packages: [`products/${id}/${kind}`] }));
  // In the order a first deployment needs: each API reads what the portal publishes, each UI its API's address.
  return [{ name: "portal", kind: "portal", id: "portal", dir: "portal", packages: ["portal/api", "portal/ui"] }, ...parts("api"), ...parts("ui")];
}

/** The units with these names, in deployment order; every unit when there are no names. */
export function pickUnits(names) {
  const units = allUnits();
  const unknown = names.filter((name) => !units.some((unit) => unit.name === name));
  if (unknown.length > 0) {
    console.error(`No such unit: ${unknown.join(", ")}. The units are ${units.map(({ name }) => name).join(", ")}.`);
    process.exit(1);
  }
  return names.length > 0 ? units.filter(({ name }) => names.includes(name)) : units;
}
