import { expect, test } from "@playwright/test";

test("mobile: home renders, menu opens, no horizontal scroll", async ({ page }) => {
  await page.goto("/ru");
  await expect(page.locator("header")).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await page.getByRole("button", { name: "Меню" }).first().click();
  await expect(page.getByRole("link", { name: "Корзина" }).first()).toBeVisible();
});
