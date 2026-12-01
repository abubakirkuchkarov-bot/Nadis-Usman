import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { prisma } from "@/server/db";
import { createOrder } from "@/server/orders/create";
import { changeOrderStatus, expireOrder, expireReservations } from "@/server/orders/status";
import { resetDb, seedCatalog, checkoutInput } from "../support/db";
import { AppError } from "@/server/errors";
import { ForbiddenError } from "@/server/permissions";

let cat: Awaited<ReturnType<typeof seedCatalog>>;

beforeEach(async () => {
  await resetDb();
  cat = await seedCatalog();
});
afterAll(async () => prisma.$disconnect());

const stockOf = async (id: string) => (await prisma.productVariant.findUniqueOrThrow({ where: { id } })).stock;

describe("order creation", () => {
  it("creates an order with server-side prices, snapshots and a unique number", async () => {
    const v = cat.v("BLK", "M");
    const r = await createOrder({ input: checkoutInput(), lines: [{ variantId: v.id, quantity: 2 }] });
    expect(r.number).toMatch(/^NDS-\d{4}-00001$/);
    const order = await prisma.order.findUniqueOrThrow({ where: { id: r.id }, include: { items: true, history: true, payments: true } });
    expect(order.subtotal).toBe(900000);
    expect(order.shippingCost).toBe(20000); // Tashkent region override
    expect(order.total).toBe(920000);
    expect(order.items[0]).toMatchObject({ variantSku: "NDS-DR-001-BLK-M", productSku: "NDS-DR-001", unitPrice: 450000, quantity: 2, sizeName: "M" });
    expect(order.history[0].toStatus).toBe("AWAITING_PAYMENT");
    expect(order.payments[0]).toMatchObject({ status: "PENDING", provider: "TELEGRAM_MANUAL" });
    expect(order.phone).toBe("+998901234567");
    expect(await stockOf(v.id)).toBe(1);
    // price change later does not affect the stored order
    await prisma.product.update({ where: { id: cat.product.id }, data: { price: 1 } });
    expect((await prisma.orderItem.findFirstOrThrow({ where: { orderId: r.id } })).unitPrice).toBe(450000);
  });

  it("guest checkout creates one CRM customer per phone and reuses it", async () => {
    const v = cat.v("BLK", "S");
    await createOrder({ input: checkoutInput(), lines: [{ variantId: v.id, quantity: 1 }] });
    await createOrder({ input: checkoutInput({ phone: "998901234567", firstName: "Other" }), lines: [{ variantId: v.id, quantity: 1 }] });
    expect(await prisma.customer.count()).toBe(1);
    expect(await prisma.order.count({ where: { placedByAccount: false } })).toBe(2);
  });

  it("refuses to oversell and never makes stock negative", async () => {
    const v = cat.v("BEI", "L");
    await expect(createOrder({ input: checkoutInput(), lines: [{ variantId: v.id, quantity: 4 }] })).rejects.toMatchObject({ code: "OUT_OF_STOCK" });
    expect(await stockOf(v.id)).toBe(3);
    expect(await prisma.order.count()).toBe(0); // rolled back, number not consumed
  });

  it("one size in stock does not imply other sizes", async () => {
    await prisma.productVariant.update({ where: { id: cat.v("BLK", "L").id }, data: { stock: 0 } });
    await expect(createOrder({ input: checkoutInput(), lines: [{ variantId: cat.v("BLK", "L").id, quantity: 1 }] })).rejects.toMatchObject({ code: "OUT_OF_STOCK" });
    await expect(createOrder({ input: checkoutInput(), lines: [{ variantId: cat.v("BLK", "M").id, quantity: 1 }] })).resolves.toBeTruthy();
  });

  it("rejects countries the store does not deliver to", async () => {
    await expect(
      createOrder({ input: checkoutInput({ country: "KZ", region: "Almaty" }), lines: [{ variantId: cat.v("BLK", "M").id, quantity: 1 }] }),
    ).rejects.toMatchObject({ code: "SHIPPING_UNAVAILABLE" });
  });

  it("handles many simultaneous checkouts: unique numbers, exact stock, no oversell", async () => {
    const v = cat.v("BLK", "M"); // stock 3
    const prayer = cat.prayer.variants[0]; // stock 10
    const attempts = 12;
    const results = await Promise.allSettled(
      Array.from({ length: attempts }, (_, i) =>
        createOrder({ input: checkoutInput({ phone: `+99890${String(1000000 + i)}` }), lines: [{ variantId: i % 2 ? v.id : prayer.id, quantity: 1 }] }),
      ),
    );
    const ok = results.filter((r) => r.status === "fulfilled") as PromiseFulfilledResult<{ number: string }>[];
    const failed = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
    const numbers = ok.map((r) => r.value.number);
    expect(new Set(numbers).size).toBe(numbers.length);
    expect(ok.length).toBe(6 + 3); // 6 prayer orders, only 3 dresses available
    expect(failed.every((f) => (f.reason as AppError).code === "OUT_OF_STOCK")).toBe(true);
    expect(await stockOf(v.id)).toBe(0);
    expect(await stockOf(prayer.id)).toBe(4);
    const seqs = numbers.map((n) => Number(n.split("-")[2])).sort((a, b) => a - b);
    expect(seqs).toEqual(Array.from({ length: ok.length }, (_, i) => i + 1)); // gap-free
  });
});

describe("promo codes", () => {
  it("applies percent promo restricted to a category and enforces usage limit atomically", async () => {
    await prisma.promoCode.create({
      data: { code: "NAMAZ10", type: "PERCENT", value: 10, usageLimit: 1, categories: { connect: [{ id: cat.cat2.id }] } },
    });
    const r = await createOrder({
      input: checkoutInput({ promoCode: "namaz10" }),
      lines: [{ variantId: cat.prayer.variants[0].id, quantity: 1 }, { variantId: cat.v("BLK", "M").id, quantity: 1 }],
    });
    const o = await prisma.order.findUniqueOrThrow({ where: { id: r.id } });
    expect(o.discountTotal).toBe(20000);
    await expect(
      createOrder({ input: checkoutInput({ promoCode: "NAMAZ10", phone: "+998911111111" }), lines: [{ variantId: cat.prayer.variants[0].id, quantity: 1 }] }),
    ).rejects.toMatchObject({ code: "PROMO_LIMIT_REACHED" });
  });

  it("first-order-only and minimum subtotal rules", async () => {
    await prisma.promoCode.create({ data: { code: "FIRST", type: "FIXED", value: 50000, firstOrderOnly: true, minSubtotal: 300000 } });
    const line = [{ variantId: cat.v("BLK", "M").id, quantity: 1 }];
    await expect(createOrder({ input: checkoutInput({ promoCode: "FIRST" }), lines: [{ variantId: cat.prayer.variants[0].id, quantity: 1 }] })).rejects.toMatchObject({
      code: "PROMO_MIN_SUBTOTAL",
    });
    await createOrder({ input: checkoutInput({ promoCode: "FIRST" }), lines: line });
    await expect(createOrder({ input: checkoutInput({ promoCode: "FIRST" }), lines: line })).rejects.toMatchObject({ code: "PROMO_FIRST_ORDER_ONLY" });
  });

  it("expired promo is rejected", async () => {
    await prisma.promoCode.create({ data: { code: "OLD", type: "FIXED", value: 1000, endsAt: new Date(Date.now() - 1000) } });
    await expect(createOrder({ input: checkoutInput({ promoCode: "OLD" }), lines: [{ variantId: cat.v("BLK", "M").id, quantity: 1 }] })).rejects.toMatchObject({
      code: "PROMO_EXPIRED",
    });
  });
});

describe("status workflow and permissions", () => {
  async function staff(role: "OWNER" | "MANAGER" | "WAREHOUSE" | "MARKETER") {
    return prisma.staffUser.create({ data: { email: `${role}@t.local`, name: role, passwordHash: "x", role } });
  }

  it("only authorized roles can confirm payment and details are required", async () => {
    const r = await createOrder({ input: checkoutInput(), lines: [{ variantId: cat.v("BLK", "M").id, quantity: 1 }] });
    const wh = await staff("WAREHOUSE");
    const mk = await staff("MARKETER");
    const mg = await staff("MANAGER");
    await expect(changeOrderStatus(wh, { orderId: r.id, to: "PAYMENT_CONFIRMED", payment: { method: "VISA", amount: r.total } })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(changeOrderStatus(mk, { orderId: r.id, to: "PAYMENT_UNDER_REVIEW" })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(changeOrderStatus(mg, { orderId: r.id, to: "PAYMENT_CONFIRMED" })).rejects.toMatchObject({ code: "PAYMENT_DETAILS_REQUIRED" });
    await changeOrderStatus(mg, { orderId: r.id, to: "PAYMENT_UNDER_REVIEW", note: "screenshot received" });
    await changeOrderStatus(mg, { orderId: r.id, to: "PAYMENT_CONFIRMED", payment: { method: "VISA", amount: r.total, reference: "TX1" } });
    const p = await prisma.payment.findFirstOrThrow({ where: { orderId: r.id } });
    expect(p).toMatchObject({ status: "CONFIRMED", confirmedById: mg.id, method: "VISA" });
    expect((await prisma.product.findUniqueOrThrow({ where: { id: cat.product.id } })).salesCount).toBe(1);
  });

  it("rejects illegal transitions and runs the delivery flow with history", async () => {
    const r = await createOrder({ input: checkoutInput(), lines: [{ variantId: cat.v("BLK", "M").id, quantity: 1 }] });
    const owner = await staff("OWNER");
    const wh = await staff("WAREHOUSE");
    await expect(changeOrderStatus(owner, { orderId: r.id, to: "SHIPPED" })).rejects.toMatchObject({ code: "STATUS_TRANSITION_NOT_ALLOWED" });
    await changeOrderStatus(owner, { orderId: r.id, to: "PAYMENT_CONFIRMED", payment: { method: "BANK_TRANSFER", amount: r.total } });
    await changeOrderStatus(wh, { orderId: r.id, to: "PACKED" });
    await changeOrderStatus(wh, { orderId: r.id, to: "SHIPPED", trackingNumber: "UZ123" });
    await changeOrderStatus(wh, { orderId: r.id, to: "DELIVERED" });
    const o = await prisma.order.findUniqueOrThrow({ where: { id: r.id }, include: { history: true } });
    expect(o.trackingNumber).toBe("UZ123");
    expect(o.shippingStatus).toBe("DELIVERED");
    expect(o.history.map((h) => h.toStatus)).toEqual(["AWAITING_PAYMENT", "PAYMENT_CONFIRMED", "PACKED", "SHIPPED", "DELIVERED"]);
    expect(await prisma.auditLog.count({ where: { entityId: r.id } })).toBe(4);
  });

  it("cancel returns stock; expired reservations are cancelled automatically", async () => {
    const v = cat.v("BEI", "S");
    const a = await createOrder({ input: checkoutInput(), lines: [{ variantId: v.id, quantity: 2 }] });
    const owner = await staff("OWNER");
    await changeOrderStatus(owner, { orderId: a.id, to: "CANCELLED" });
    expect(await stockOf(v.id)).toBe(3);
    const b = await createOrder({ input: checkoutInput(), lines: [{ variantId: v.id, quantity: 3 }], now: new Date(Date.now() - 100 * 3600_000) });
    expect(await stockOf(v.id)).toBe(0);
    expect(await expireReservations()).toBe(1);
    expect(await stockOf(v.id)).toBe(3);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("CANCELLED");
  });

  it("expiry never cancels an order confirmed or put under review after the job read the list", async () => {
    const v = cat.v("BLK", "L");
    const past = new Date(Date.now() - 100 * 3600_000);
    const mg = await staff("MANAGER");
    const paid = await createOrder({ input: checkoutInput(), lines: [{ variantId: v.id, quantity: 1 }], now: past });
    const review = await createOrder({ input: checkoutInput(), lines: [{ variantId: v.id, quantity: 1 }], now: past });
    // Simulates the race: the job selected both orders, then staff acted before the job reached them.
    await changeOrderStatus(mg, { orderId: paid.id, to: "PAYMENT_CONFIRMED", payment: { method: "VISA", amount: paid.total } });
    await changeOrderStatus(mg, { orderId: review.id, to: "PAYMENT_UNDER_REVIEW" });
    expect(await expireOrder(paid.id)).toBe(false);
    expect(await expireOrder(review.id)).toBe(false);
    const o = await prisma.order.findUniqueOrThrow({ where: { id: paid.id }, include: { payments: true } });
    expect(o.status).toBe("PAYMENT_CONFIRMED");
    expect(o.payments[0].status).toBe("CONFIRMED");
    expect((await prisma.order.findUniqueOrThrow({ where: { id: review.id } })).status).toBe("PAYMENT_UNDER_REVIEW");
    expect(await stockOf(v.id)).toBe(1); // both reservations still held
    expect(await expireReservations()).toBe(0);
  });

  it("returning from review to awaiting payment opens a fresh reservation window", async () => {
    const v = cat.v("BLK", "S");
    const mg = await staff("MANAGER");
    const r = await createOrder({ input: checkoutInput(), lines: [{ variantId: v.id, quantity: 1 }], now: new Date(Date.now() - 100 * 3600_000) });
    await changeOrderStatus(mg, { orderId: r.id, to: "PAYMENT_UNDER_REVIEW" });
    await changeOrderStatus(mg, { orderId: r.id, to: "AWAITING_PAYMENT", note: "payment not found yet" });
    const o = await prisma.order.findUniqueOrThrow({ where: { id: r.id } });
    expect(o.reservedUntil!.getTime()).toBeGreaterThan(Date.now() + 3600_000);
    expect(await expireReservations()).toBe(0);
    expect(await stockOf(v.id)).toBe(2);
  });

  it("payment confirmation racing the expiry job ends in one consistent state", async () => {
    const owner = await staff("OWNER");
    for (let i = 0; i < 5; i++) {
      const v = cat.v("BEI", "M");
      const before = await stockOf(v.id);
      const r = await createOrder({ input: checkoutInput(), lines: [{ variantId: v.id, quantity: 1 }], now: new Date(Date.now() - 100 * 3600_000) });
      const [, expired] = await Promise.allSettled([
        changeOrderStatus(owner, { orderId: r.id, to: "PAYMENT_CONFIRMED", payment: { method: "VISA", amount: r.total } }),
        expireOrder(r.id),
      ]);
      const o = await prisma.order.findUniqueOrThrow({ where: { id: r.id }, include: { payments: true } });
      if (o.status === "CANCELLED") {
        expect(expired).toMatchObject({ status: "fulfilled", value: true });
        expect(o.payments.every((p) => p.status !== "CONFIRMED")).toBe(true);
        expect(await stockOf(v.id)).toBe(before);
      } else {
        expect(o.status).toBe("PAYMENT_CONFIRMED");
        expect(await stockOf(v.id)).toBe(before - 1);
        await changeOrderStatus(owner, { orderId: r.id, to: "CANCELLED" }); // restore stock for the next round
      }
    }
  });

  it("loyalty: earn on delivery for account orders, redeem with limit, reverse on refund", async () => {
    const customer = await prisma.customer.create({ data: { firstName: "A", phone: "+998935555555", passwordHash: "x", bonusBalance: 500000 } });
    const owner = await staff("OWNER");
    const r = await createOrder({
      input: checkoutInput({ phone: "+998935555555", bonusToUse: 500000 }),
      lines: [{ variantId: cat.v("BLK", "M").id, quantity: 1 }],
      sessionCustomerId: customer.id,
    });
    const o = await prisma.order.findUniqueOrThrow({ where: { id: r.id } });
    expect(o.bonusUsed).toBe(135000); // 30% of 450 000
    expect((await prisma.customer.findUniqueOrThrow({ where: { id: customer.id } })).bonusBalance).toBe(365000);
    for (const to of ["PAYMENT_CONFIRMED", "PACKED", "SHIPPED", "DELIVERED"] as const) {
      await changeOrderStatus(owner, { orderId: r.id, to, payment: { method: "CASH", amount: o.total } });
    }
    const earned = Math.floor(((o.total - o.shippingCost) * 3) / 100);
    expect((await prisma.customer.findUniqueOrThrow({ where: { id: customer.id } })).bonusBalance).toBe(365000 + earned);
    await changeOrderStatus(owner, { orderId: r.id, to: "REFUNDED", restock: true });
    expect((await prisma.customer.findUniqueOrThrow({ where: { id: customer.id } })).bonusBalance).toBe(500000);
    expect(await stockOf(cat.v("BLK", "M").id)).toBe(3);
    expect(await prisma.loyaltyTransaction.count({ where: { customerId: customer.id } })).toBe(4);
  });
});
