import { expect, test } from "@playwright/test";
import sharp from "sharp";

const ORIGIN = new URL(process.env.E2E_BASE_URL || "http://localhost:3000").origin;

test("admin requires a session and protects APIs", async ({ page, request }) => {
  await page.goto("/admin/orders");
  await expect(page).toHaveURL(/\/admin\/login/);
  expect((await request.get("/api/admin/exports/customers")).status()).toBe(403);
  expect((await request.post("/api/admin/products/x/images/order", { data: { ids: [] }, headers: { origin: ORIGIN } })).status()).toBe(401);
  expect((await request.get("/api/admin/photos")).status()).toBe(401);
  expect((await request.post("/api/admin/photos/apply", { data: { placements: [] }, headers: { origin: ORIGIN } })).status()).toBe(401);
});

test("wrong password is rejected", async ({ page }) => {
  await page.goto("/admin/login");
  await page.locator('input[type="email"]').fill("owner@nadisosman.local");
  await page.locator('input[type="password"]').fill("definitely-wrong-1");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/admin\/login/);
  await expect(page.getByRole("alert")).toBeVisible();
});

test("owner can sign in and open every section", async ({ page }) => {
  test.skip(!process.env.OWNER_PASSWORD, "OWNER_PASSWORD not set");
  await page.goto("/admin/login");
  await page.locator('input[type="email"]').fill(process.env.OWNER_EMAIL || "owner@nadisosman.local");
  await page.locator('input[type="password"]').fill(process.env.OWNER_PASSWORD!);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/admin$/);
  for (const s of ["orders", "payments", "products", "photos", "categories", "inventory", "customers", "discounts", "promos", "loyalty", "marketing", "banners", "content", "analytics", "shipping", "settings", "staff", "audit"]) {
    const res = await page.goto(`/admin/${s}`);
    expect(res?.status(), s).toBe(200);
    await expect(page.locator("h1")).toBeVisible();
  }
});

test("photo studio: upload, unmatched photo waits in the inbox, delete", async ({ page }) => {
  test.skip(!process.env.OWNER_PASSWORD, "OWNER_PASSWORD not set");
  await page.goto("/admin/login");
  await page.locator('input[type="email"]').fill(process.env.OWNER_EMAIL || "owner@nadisosman.local");
  await page.locator('input[type="password"]').fill(process.env.OWNER_PASSWORD!);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto("/admin/photos");
  const name = `E2E_${Date.now()}.jpg`;
  const buffer = await sharp({ create: { width: 600, height: 800, channels: 3, background: { r: 90, g: 110, b: 100 } } }).jpeg().toBuffer();
  await page.getByTestId("photo-input").setInputFiles({ name, mimeType: "image/jpeg", buffer });
  await expect(page.getByTestId("photo-notice")).toContainText("Ждут ручной расстановки: 1");
  const tile = page.getByTestId("photo-item").filter({ hasText: name });
  await expect(tile).toBeVisible();
  await tile.click();
  await expect(page.getByTestId("photo-assign")).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: /^Удалить \(1\)$/ }).click();
  await expect(tile).toHaveCount(0);
});
