import { defineConfig, devices } from "@playwright/test";
import "dotenv/config";

/**
 * E2E tests run against a running app (default http://localhost:3000, started with `npm run dev`
 * or `npm run build && npm start`) backed by the local dev database with demo data
 * (`npm run seed:demo`). They place real orders in that database — never point them at production.
 */
const baseURL = process.env.E2E_BASE_URL || "http://localhost:3000";
if (/nadisosman\.(uz|com)/.test(baseURL)) throw new Error("Refusing to run e2e against production");

// E2E places real orders, so by default it only runs against a local app backed by a local database.
const LOCAL = ["localhost", "127.0.0.1", "[::1]", "::1"];
const allowRemote = process.env.E2E_ALLOW_REMOTE === "1"; // only for a disposable staging copy
if (!allowRemote && !LOCAL.includes(new URL(baseURL).hostname)) throw new Error(`Refusing to run e2e against ${baseURL}`);
const dbHost = (() => {
  try {
    return new URL(process.env.DATABASE_URL ?? "").hostname;
  } catch {
    return "";
  }
})();
if (!allowRemote && dbHost && !LOCAL.includes(dbHost)) throw new Error(`Refusing to run e2e: DATABASE_URL points at ${dbHost}, not a local database`);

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
