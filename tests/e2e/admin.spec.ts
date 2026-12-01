import { expect, test } from "@playwright/test";

test("admin requires a session and protects APIs", async ({ page, request }) => {
  await page.goto("/admin/orders");
  await expect(page).toHaveURL(/\/admin\/login/);
  expect((await request.get("/api/admin/exports/customers")).status()).toBe(403);
  expect((await request.post("/api/admin/products/x/images/order", { data: { ids: [] }, headers: { origin: "http://localhost:3000" } })).status()).toBe(401);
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
  for (const s of ["orders", "payments", "products", "categories", "inventory", "customers", "discounts", "promos", "loyalty", "marketing", "banners", "content", "analytics", "shipping", "settings", "staff", "audit"]) {
    const res = await page.goto(`/admin/${s}`);
    expect(res?.status(), s).toBe(200);
    await expect(page.locator("h1")).toBeVisible();
  }
});
