import { defineConfig, devices } from "@playwright/test";
import "dotenv/config";

/**
 * E2E tests run against a running app (default http://localhost:3000, started with `npm run dev`
 * or `npm run build && npm start`) backed by the local dev database with demo data
 * (`npm run seed:demo`). They place real orders in that database — never point them at production.
 */
const baseURL = process.env.E2E_BASE_URL || "http://localhost:3000";
if (/nadisosman\.(uz|com)/.test(baseURL)) throw new Error("Refusing to run e2e against production");

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: { baseURL, trace: "retain-on-failure", locale: "ru-RU" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: /mobile.spec.ts/ },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /mobile\.spec\.ts/ },
  ],
  webServer: process.env.E2E_BASE_URL ? undefined : { command: "npm run dev", url: baseURL, reuseExistingServer: true, timeout: 180_000 },
});
