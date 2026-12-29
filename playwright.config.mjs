import { defineConfig } from "@playwright/test";

// Run by `task test`, which starts the stack first. One worker, because the tests change what is deployed.
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  timeout: 60_000,
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL: process.env.LOCAL_EDGE, actionTimeout: 5_000, screenshot: "only-on-failure" },
});
