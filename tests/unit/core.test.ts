import { describe, it, expect } from "vitest";
import { normalizePhone } from "@/lib/phone";
import { computePromoDiscount, computeTotals, computeShipping, maxRedeemableBonus } from "@/lib/pricing";
import { buildTelegramMessage, telegramPaymentUrl } from "@/server/telegram/link";
import { hasPermission, permissionForStatus } from "@/server/permissions";
import { canTransition } from "@/lib/order-status";
import { slugify, variantSku } from "@/lib/sku";
import { formatOrderNumber } from "@/server/orders/number";
import { formatMoney } from "@/lib/format";

describe("phone", () => {
  it("normalizes uzbek and international numbers", () => {
    expect(normalizePhone("90 123-45-67")).toBe("+998901234567");
    expect(normalizePhone("+998 (90) 123 45 67")).toBe("+998901234567");
    expect(normalizePhone("0049 151 23456789")).toBe("+4915123456789");
    expect(normalizePhone("+99890123")).toBeNull();
    expect(normalizePhone("abc")).toBeNull();
  });
});

describe("pricing", () => {
  const lines = [
    { categoryId: "a", unitPrice: 100000, quantity: 2 },
    { categoryId: "b", unitPrice: 50000, quantity: 1 },
  ];
  it("percent and fixed promos, category restriction, bundle minimum", () => {
    expect(computePromoDiscount({ type: "PERCENT", value: 10, minSubtotal: 0, minQuantity: 0, categoryIds: [] }, lines)).toEqual({ ok: true, discount: 25000 });
    expect(computePromoDiscount({ type: "PERCENT", value: 10, minSubtotal: 0, minQuantity: 0, categoryIds: ["b"] }, lines)).toEqual({ ok: true, discount: 5000 });
    expect(computePromoDiscount({ type: "FIXED", value: 999999, minSubtotal: 0, minQuantity: 0, categoryIds: ["b"] }, lines)).toEqual({ ok: true, discount: 50000 });
    expect(computePromoDiscount({ type: "FIXED", value: 1, minSubtotal: 0, minQuantity: 3, categoryIds: ["a"] }, lines)).toEqual({ ok: false, code: "PROMO_MIN_QUANTITY" });
    expect(computePromoDiscount({ type: "FIXED", value: 1, minSubtotal: 300000, minQuantity: 0, categoryIds: [] }, lines)).toEqual({ ok: false, code: "PROMO_MIN_SUBTOTAL" });
  });
  it("free shipping threshold, bonus cap and totals", () => {
    expect(computeShipping({ price: 30000, freeFrom: 500000 }, 500000)).toBe(0);
    expect(computeShipping({ price: 30000, freeFrom: 500000 }, 499999)).toBe(30000);
    expect(maxRedeemableBonus(1000000, 200000, 30)).toBe(60000);
    const t = computeTotals({ lines, shipping: { price: 30000, freeFrom: null }, bonusRequested: 999999, bonusBalance: 10000, maxRedeemPercent: 30 });
    expect(t).toMatchObject({ subtotal: 250000, bonusUsed: 10000, shipping: 30000, total: 270000 });
  });
});

describe("telegram payment link", () => {
  const order = { number: "NDS-2026-00125", total: 450000, locale: "ru", items: [{ name: "Elegant Dress", color: "Black", size: "M", sku: "NDS-DR-001", quantity: 1 }] };
  it("builds the message from the real order without address or phone", () => {
    const msg = buildTelegramMessage(order);
    expect(msg).toContain("Номер заказа: NDS-2026-00125");
    expect(msg).toContain("Elegant Dress — Black / M");
    expect(msg).toContain("Артикул: NDS-DR-001");
    expect(msg).toContain("Сумма: 450 000 UZS");
    const url = telegramPaymentUrl(order, "nadisosman");
    expect(url.startsWith("https://t.me/nadisosman?text=")).toBe(true);
    expect(decodeURIComponent(url.split("text=")[1])).toBe(msg);
  });
  it("is translated and truncates very long orders", () => {
    expect(buildTelegramMessage({ ...order, locale: "uz" })).toContain("Buyurtma raqami");
    expect(buildTelegramMessage({ ...order, locale: "en" })).toContain("Order number");
    const many = { ...order, items: Array.from({ length: 40 }, () => order.items[0]) };
    expect(buildTelegramMessage(many)).toContain("25");
    expect(telegramPaymentUrl(many).length).toBeLessThan(8000);
  });
});

describe("roles and statuses", () => {
  it("role matrix", () => {
    expect(hasPermission("OWNER", "staff.edit")).toBe(true);
    expect(hasPermission("MANAGER", "payments.confirm")).toBe(true);
    expect(hasPermission("WAREHOUSE", "payments.confirm")).toBe(false);
    expect(hasPermission("WAREHOUSE", "inventory.edit")).toBe(true);
    expect(hasPermission("MARKETER", "promos.edit")).toBe(true);
    expect(hasPermission("MARKETER", "orders.view")).toBe(false);
    expect(permissionForStatus("PAYMENT_CONFIRMED")).toBe("payments.confirm");
  });
  it("transitions", () => {
    expect(canTransition("AWAITING_PAYMENT", "PAYMENT_CONFIRMED")).toBe(true);
    expect(canTransition("AWAITING_PAYMENT", "SHIPPED")).toBe(false);
    expect(canTransition("CANCELLED", "AWAITING_PAYMENT")).toBe(false);
  });
});

describe("identifiers & format", () => {
  it("order number, variant sku, slug, money", () => {
    expect(formatOrderNumber(2026, 125)).toBe("NDS-2026-00125");
    expect(variantSku("nds-dr-001", "blk", "m")).toBe("NDS-DR-001-BLK-M");
    expect(slugify("Элегантное платье")).toBe("elegantnoe-plate");
    expect(formatMoney(450000, "ru")).toBe("450 000 сум");
  });
});
