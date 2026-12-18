import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
if (existsSync(".env.test")) loadEnvFile(".env.test");
export default defineConfig({
  testDir: "tests/browser",
  outputDir: "test-results/playwright",
  expect: { timeout: 30000 },
  timeout: 90000,
  use: {
    baseURL: process.env.APP_URL || "http://localhost:3000",
    channel: process.env.BROWSER_CHANNEL,
  },
});
