import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { expect, test } from "@playwright/test";

const password = "Hungover-Coder-1";
const node = (...args) => execFileSync("node", args, { encoding: "utf8" });
const products = (page) => page.getByRole("navigation", { name: "Products" }).getByRole("link");

async function signIn(page, email) {
  await page.goto("/");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(products(page).first()).toBeVisible();
}

test("each product works inside the portal, on one sign-in", async ({ page }) => {
  await signIn(page, "alex@example.com");
  await expect(products(page)).toHaveText([/Cellar/, /Rota/, /Tasting/]);

  const use = async (product, heading, fields, shown) => {
    await products(page).filter({ hasText: product }).click();
    await expect(page.getByRole("heading", { name: heading })).toBeVisible(); // two products have a field called Beer
    for (const [label, value] of Object.entries(fields)) await page.getByLabel(label).fill(value);
    await page.getByRole("button", { name: "Add" }).click();
    await expect(page.getByRole("listitem")).toContainText(shown);
    await page.reload();
    await expect(page.getByRole("listitem")).toContainText(shown);
    await page.getByRole("button", { name: /^Remove/ }).click();
    await expect(page.getByRole("listitem")).toHaveCount(0);
  };
  await use("Cellar", "Cellar", { Beer: "Best Bitter", Kegs: "3" }, "Best Bitter 3 kegs");
  await use("Tasting", "Tasting notes", { Beer: "Morning After", Rating: "4" }, "Morning After 4/5");
  await use("Rota", "Rota", { Person: "Sam", Day: "2027-01-01" }, "Sam 2027-01-01");
});

test("people see only their products, and the other APIs refuse them", async ({ page }) => {
  const tokens = [];
  page.on("request", (request) => tokens.push(request.headers().authorization));
  await signIn(page, "sam@example.com");
  await expect(products(page)).toHaveText([/Tasting/]);

  const authorization = tokens.find((token) => token?.startsWith("Bearer "));
  const status = (url, headers) => page.evaluate(async ([to, using]) => (await fetch(to, { headers: using })).status, [url, headers]);
  const api = (product, path) => `${process.env.LOCAL_EDGE.replace("//", `//${product}-api.`)}${path}`;
  expect(await status(api("tasting", "/notes"), { authorization })).toBe(200);
  expect(await status(api("cellar", "/kegs"), { authorization })).toBe(403);
  expect(await status(api("rota", "/shifts"), { authorization })).toBe(403);
  // Without a token API Gateway answers, not the Lambda. Asked for directly, as not every system resolves *.localhost outside a browser.
  expect((await fetch(`${readFileSync(".local/routes/tasting-api", "utf8")}/notes`)).status).toBe(401);
});

test("a UI is deployed alone: nothing else changes", async ({ page }) => {
  await signIn(page, "alex@example.com");
  const versionOf = async (product) => {
    await products(page).filter({ hasText: product }).click();
    await expect(page.getByRole("contentinfo")).toContainText(product);
    return page.getByRole("contentinfo").textContent();
  };
  const portal = () => page.locator("script[src]").first().getAttribute("src");
  const before = { rota: await versionOf("Rota"), tasting: await versionOf("Tasting"), portal: await portal() };

  execFileSync("node", ["scripts/deploy.mjs", "rota-ui"], { env: { ...process.env, UNIT_VERSION: "second" } });
  await page.reload();

  expect(await versionOf("Rota")).toContain("version second");
  expect(await versionOf("Tasting")).toBe(before.tasting);
  expect(await portal()).toBe(before.portal);
});

test("a UI that is down takes nothing else with it", async ({ page }) => {
  await page.route(/\/\/cellar\.localhost/, (route) => route.abort());
  await signIn(page, "alex@example.com");
  await products(page).filter({ hasText: "Cellar" }).click();
  await expect(page.getByRole("alert")).toContainText("Cellar is not available right now");
  await products(page).filter({ hasText: "Tasting" }).click();
  await expect(page.getByRole("heading", { name: "Tasting notes" })).toBeVisible();
});

test("a new product slots in, and out, without the portal being touched", async ({ page }) => {
  test.setTimeout(180_000); // it installs, deploys and removes two units
  const made = ["products/e2edemo", ".github/workflows/e2edemo-api.yml", ".github/workflows/e2edemo-ui.yml"];
  if (made.some((path) => existsSync(path))) throw new Error("products/e2edemo is this test's own name: move yours first");
  await signIn(page, "alex@example.com");
  await expect(products(page)).toHaveCount(3);
  try {
    node("scripts/new-product.mjs", "e2edemo", "Events");
    node("scripts/deploy.mjs", "e2edemo-api", "e2edemo-ui");
    node("scripts/users.mjs", "grant", "alex@example.com", "e2edemo");

    await page.reload();
    await products(page).filter({ hasText: "Events" }).click();
    await page.getByLabel("Text").fill("Quiz night");
    await page.getByRole("button", { name: "Add" }).click();
    await expect(page.getByRole("listitem")).toContainText("Quiz night");

    node("scripts/deploy.mjs", "--remove", "e2edemo-ui", "e2edemo-api");
    await page.goto("/");
    await expect(products(page)).toHaveText([/Cellar/, /Rota/, /Tasting/]);
  } finally {
    for (const path of made) rmSync(path, { recursive: true, force: true });
  }
});
