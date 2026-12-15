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

test("new product: photos are added in the form, fields survive an error", async ({ page }) => {
  test.skip(!process.env.OWNER_PASSWORD, "OWNER_PASSWORD not set");
  await page.goto("/admin/login");
  await page.locator('input[type="email"]').fill(process.env.OWNER_EMAIL || "owner@nadisosman.local");
  await page.locator('input[type="password"]').fill(process.env.OWNER_PASSWORD!);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/admin$/);

  await page.goto("/admin/products/new");
  const photo = (background: string) => sharp({ create: { width: 600, height: 800, channels: 3, background } }).jpeg().toBuffer();
  await page.locator('main input[type="file"]').setInputFiles([
    { name: "first.jpg", mimeType: "image/jpeg", buffer: await photo("#884422") },
    { name: "second.jpg", mimeType: "image/jpeg", buffer: await photo("#224488") },
    { name: "extra.jpg", mimeType: "image/jpeg", buffer: await photo("#228844") },
  ]);
  await page.getByRole("button", { name: "Убрать фото extra.jpg" }).click();
  await page.locator('[name="categoryId"]').selectOption({ index: 1 });
  await expect(page.locator('[name="sku"]')).toHaveValue(/^NDS-[A-Z]{2,4}-\d{3,}$/);
  const sku = `NDS-E2E-${Date.now() % 1_000_000}`;
  await page.locator('[name="sku"]').fill(sku);
  await page.locator('[name="categoryId"]').selectOption({ index: 2 });
  await expect(page.locator('[name="sku"]'), "a typed SKU is kept").toHaveValue(sku);
  await page.locator('[name="nameRu"]').fill("Тест E2E");
  await page.locator('[name="price"]').fill("100000");
  await page.getByRole("button", { name: "Создать товар" }).click();
  await expect(page.locator("main form").getByRole("alert")).toContainText("Выберите хотя бы один цвет");
  await expect(page.locator('[name="nameRu"]')).toHaveValue("Тест E2E");

  await page.locator('[name="colors[]"]').first().check();
  await page.locator('[name="sizes[]"]').first().check();
  await page.getByRole("button", { name: "Создать товар" }).click();
  await expect(page).toHaveURL(/created=1$/, { timeout: 60_000 });
  const gallery = page.locator("main li[draggable]");
  await expect(gallery).toHaveCount(2);
  await expect(gallery.first()).toContainText("first.jpg");
  await expect(gallery.first()).toContainText("Главное");

  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Удалить товар" }).click();
  await expect(page).toHaveURL(/\/admin\/products$/);
});
