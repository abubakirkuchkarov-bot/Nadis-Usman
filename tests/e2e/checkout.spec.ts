import { expect, test } from "@playwright/test";
import { inStockVariantUrl } from "./helpers";

test("guest checkout creates a numbered order and a Telegram payment link without personal data", async ({ page, request }) => {
  await page.goto(await inStockVariantUrl(request));
  await page.getByTestId("add-to-cart").click();
  await expect(page.getByRole("dialog").or(page.locator("aside")).first()).toBeVisible();

  await page.goto("/ru/checkout");
  await page.locator("#f-firstName").fill("Тест");
  await page.locator("#f-lastName").fill("Покупатель");
  await page.locator("#f-phone").fill("+998 90 111 22 33");
  await page.locator("#f-region").selectOption({ index: 1 });
  await page.locator("#f-city").fill("Ташкент");
  await page.locator("#f-street").fill("ул. Секретная");
  await page.locator("#f-house").fill("77");
  await page.getByTestId("place-order").click();

  await page.waitForURL(/\/ru\/order\/[A-Za-z0-9_-]+/, { timeout: 30_000 });
  await expect(page.getByText(/NDS-\d{4}-\d{5}/).first()).toBeVisible();
  const href = await page.getByTestId("pay-telegram").getAttribute("href");
  expect(href).toMatch(/^https:\/\/t\.me\/[A-Za-z0-9_]+\?text=/);
  const text = decodeURIComponent(href!.split("?text=")[1]);
  expect(text).toMatch(/NDS-\d{4}-\d{5}/);
  // Address and phone must never be put into the Telegram URL.
  expect(text).not.toContain("Секретная");
  expect(text).not.toContain("111");
});

test("cart survives a language switch", async ({ page, request }) => {
  await page.goto(await inStockVariantUrl(request));
  await page.getByTestId("add-to-cart").click();
  const cartBtn = page.getByRole("button", { name: "Корзина", exact: true });
  await expect(cartBtn).toHaveText(/^[1-9]d*$/);
  const before = Number(await cartBtn.innerText());
  await page.goto(page.url().replace("/ru/", "/en/"));
  await expect(page.getByRole("button", { name: "Bag", exact: true })).toHaveText(String(before));
  await page.goto("/uz/cart");
  await expect(page.getByTestId("place-order")).toHaveCount(0); // cart page, not checkout
  await expect(page.locator("main")).not.toContainText("bo‘sh");
});
