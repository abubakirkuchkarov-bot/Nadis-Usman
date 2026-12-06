import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/server/db";
import { createOrder } from "@/server/orders/create";
import { changeOrderStatus, expireOrder } from "@/server/orders/status";
import { deliverPending, flushNotifications, processEvents } from "@/server/notifications";
import { newOrderText } from "@/server/telegram/messages";
import { staffLinkPayload, parseStaffLinkPayload, STAFF_LINK_TTL_SECONDS } from "@/server/telegram/link-account";
import { POST as webhook } from "@/app/api/telegram/webhook/route";
import { defaultNotify } from "@/lib/staff-notify";
import { resetDb, seedCatalog, checkoutInput } from "../support/db";

const TOKEN = "123456:TEST-token-never-in-messages";
type Call = { url: string; body: { chat_id: string; text: string; reply_markup?: unknown } };
let calls: Call[] = [];
let mode: "ok" | "down" | "forbidden" | "busy" = "ok";

function stubTelegram() {
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (mode === "down") throw new TypeError(`fetch failed for ${url}`); // the URL contains the token
    calls.push({ url, body: JSON.parse(String(init.body)) });
    if (mode === "forbidden") return new Response(JSON.stringify({ ok: false, description: "Forbidden: bot was blocked by the user" }), { status: 403 });
    if (mode === "busy") return new Response(JSON.stringify({ ok: false, description: "Too Many Requests", parameters: { retry_after: 30 } }), { status: 429 });
    return new Response(JSON.stringify({ ok: true, result: {} }), { status: 200 });
  });
}

async function staff(name: string, role: "OWNER" | "MANAGER" | "WAREHOUSE" | "MARKETER", chatId: string | null, notify: string[], isActive = true) {
  return prisma.staffUser.create({ data: { email: `${name}@test.local`, name, role, passwordHash: "x", telegramChatId: chatId, telegramNotify: notify, isActive } });
}

async function placeOrder(v: { id: string }, over: Record<string, unknown> = {}) {
  return createOrder({ input: checkoutInput(over) as never, lines: [{ variantId: v.id, quantity: 2 }] });
}

const sentTo = () => calls.map((c) => c.body.chat_id).sort();

describe("staff Telegram notifications", () => {
  let cat: Awaited<ReturnType<typeof seedCatalog>>;
  beforeEach(async () => {
    await resetDb();
    cat = await seedCatalog();
    calls = [];
    mode = "ok";
    process.env.TELEGRAM_BOT_TOKEN = TOKEN;
    process.env.APP_URL = "http://localhost:3002";
    delete process.env.TELEGRAM_OWNER_CHAT_IDS;
    stubTelegram();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("queues the new-order notification in the order transaction and sends it to the chosen recipients only", async () => {
    await staff("Owner", "OWNER", "1001", defaultNotify("OWNER"));
    await staff("Manager", "MANAGER", "1002", ["ORDER_NEW"]);
    await staff("Warehouse", "WAREHOUSE", "1003", ["ORDER_PAID"]);
    await staff("Marketer", "MARKETER", "1004", ["ORDER_NEW"]); // role may not see orders → never receives them
    await staff("Former", "MANAGER", "1005", ["ORDER_NEW"], false); // inactive

    const order = await placeOrder(cat.v("BLK", "M"));
    expect(await prisma.notificationEvent.count({ where: { orderId: order.id, type: "order.new" } })).toBe(1);

    await flushNotifications();
    expect(sentTo()).toEqual(["1001", "1002"]);
    const text = calls[0].body.text;
    expect(text).toContain(order.number);
    expect(text).toContain("Malika Karimova");
    expect(text).toContain("+998901234567");
    expect(text).toContain("Элегантное платье");
    expect(text).toContain("Чёрный · M · 2 шт.");
    expect(text).toContain("NDS-DR-001-BLK-M");
    expect(text).toMatch(/Итого: .*920 000 UZS/);
    expect(text).toContain("Доставка по адресу: Узбекистан, Ташкент, Ташкент");
    // Never the street address, never a secret.
    expect(text).not.toContain("Amir Temur");
    for (const c of calls) expect(JSON.stringify(c.body)).not.toContain(TOKEN);
    // Telegram rejects localhost buttons, so none is attached locally.
    expect(calls[0].body.reply_markup).toBeUndefined();

    // Running again sends nothing twice.
    await flushNotifications();
    expect(calls).toHaveLength(2);
    expect(await prisma.telegramMessage.count({ where: { status: "SENT" } })).toBe(2);
  });

  it("keeps the order when Telegram is down and delivers on a later retry", async () => {
    await staff("Owner", "OWNER", "1001", ["ORDER_NEW"]);
    mode = "down";
    const order = await placeOrder(cat.v("BEI", "S"));
    expect(await prisma.order.count({ where: { id: order.id } })).toBe(1);

    await flushNotifications();
    let m = await prisma.telegramMessage.findFirstOrThrow();
    expect(m.status).toBe("PENDING");
    expect(m.attempts).toBe(1);
    expect(m.nextAttemptAt.getTime()).toBeGreaterThan(Date.now());
    expect(m.lastError).not.toContain(TOKEN); // the error echoed the URL with the token
    expect(m.lastError).toContain("***");

    // Not due yet: nothing is sent.
    mode = "ok";
    await deliverPending();
    expect(calls).toHaveLength(0);

    await prisma.telegramMessage.update({ where: { id: m.id }, data: { nextAttemptAt: new Date(Date.now() - 1000) } });
    await deliverPending();
    m = await prisma.telegramMessage.findFirstOrThrow();
    expect(m.status).toBe("SENT");
    expect(m.attempts).toBe(2);
    expect(calls).toHaveLength(1);
  });

  it("gives up on permanent errors, waits as Telegram asks on 429, and stops after the last attempt", async () => {
    await staff("Owner", "OWNER", "1001", ["ORDER_NEW"]);
    await placeOrder(cat.v("BLK", "S"));
    mode = "forbidden";
    await flushNotifications();
    expect((await prisma.telegramMessage.findFirstOrThrow()).status).toBe("FAILED");

    await placeOrder(cat.v("BLK", "L"));
    mode = "busy";
    await flushNotifications();
    const busy = await prisma.telegramMessage.findFirstOrThrow({ where: { status: "PENDING" } });
    // The pause is the longer of the backoff (1 min) and Telegram's retry_after (30 s).
    expect(busy.nextAttemptAt.getTime() - Date.now()).toBeGreaterThan(55_000);
    expect(busy.status).toBe("PENDING");

    await prisma.telegramMessage.update({ where: { id: busy.id }, data: { attempts: 7, nextAttemptAt: new Date(Date.now() - 1000) } });
    await deliverPending();
    expect((await prisma.telegramMessage.findUniqueOrThrow({ where: { id: busy.id } })).status).toBe("FAILED");
  });

  it("waits for the token instead of losing messages when the bot is not configured yet", async () => {
    delete process.env.TELEGRAM_BOT_TOKEN;
    await staff("Owner", "OWNER", "1001", ["ORDER_NEW"]);
    await placeOrder(cat.v("BLK", "M"));
    await flushNotifications();
    const m = await prisma.telegramMessage.findFirstOrThrow();
    expect(m.status).toBe("PENDING");
    expect(m.lastError).toBe("TELEGRAM_BOT_TOKEN not set");
    expect(await prisma.notificationLog.count({ where: { status: "SENT" } })).toBe(0);
  });

  it("notifies status changes by type, never the person who made the change", async () => {
    const owner = await staff("Owner", "OWNER", "1001", defaultNotify("OWNER"));
    await staff("Manager", "MANAGER", "1002", ["ORDER_NEW", "ORDER_CANCELLED"]);
    await staff("Warehouse", "WAREHOUSE", "1003", ["ORDER_PAID", "ORDER_FULFILMENT"]);
    const order = await placeOrder(cat.v("BLK", "M"));
    await flushNotifications();
    calls = [];

    await changeOrderStatus({ id: owner.id, role: "OWNER" }, { orderId: order.id, to: "PAYMENT_CONFIRMED", payment: { method: "Visa", amount: order.total } });
    await flushNotifications();
    expect(sentTo()).toEqual(["1003"]); // owner made the change, manager did not choose "paid"
    const text = calls[0].body.text;
    expect(text).toContain(`${order.number}: Оплата подтверждена`);
    expect(text).toContain("Изменил(а): Owner");
    expect(text).toContain("Получено: 920 000 UZS (Visa)");
    expect(text).toContain("Собрать");
    expect(text).not.toContain("Amir Temur");
  });

  it("notifies automatic cancellation when the reservation expires", async () => {
    await staff("Manager", "MANAGER", "1002", ["ORDER_CANCELLED"]);
    const order = await placeOrder(cat.v("BLK", "M"));
    await prisma.order.update({ where: { id: order.id }, data: { reservedUntil: new Date(Date.now() - 60_000) } });
    expect(await expireOrder(order.id)).toBe(true);
    await flushNotifications();
    expect(sentTo()).toEqual(["1002"]);
    expect(calls[0].body.text).toContain("Автоматически");
    expect(calls[0].body.text).toContain("Резерв истёк");
  });

  it("adds TELEGRAM_OWNER_CHAT_IDS without duplicates and attaches the admin button on a public URL", async () => {
    process.env.TELEGRAM_OWNER_CHAT_IDS = "1001, 2002";
    process.env.APP_URL = "https://nadisosman.uz";
    await staff("Owner", "OWNER", "1001", ["ORDER_NEW"]);
    const order = await placeOrder(cat.v("BLK", "M"));
    await flushNotifications();
    expect(sentTo()).toEqual(["1001", "2002"]);
    expect(JSON.stringify(calls[0].body.reply_markup)).toContain(`https://nadisosman.uz/admin/orders/${order.id}`);
  });

  it("escapes customer input in the HTML message", () => {
    const text = newOrderText({
      number: "NDS-2026-00001", createdAt: new Date("2026-12-06T10:00:00Z"), status: "AWAITING_PAYMENT",
      firstName: "<b>Hack</b>", lastName: "&", phone: "+998", countryName: "Узбекистан", region: "Ташкент", city: "Ташкент",
      etaMinDays: 1, etaMaxDays: 2, subtotal: 1, discountTotal: 0, promoCodeText: null, bonusUsed: 0, shippingCost: 0, total: 1,
      reservedUntil: null, comment: "<script>", trackingNumber: null, carrier: null,
      items: [{ name: "A<B", color: "c", size: "M", sku: "S", quantity: 1, unitPrice: 1, lineTotal: 1 }],
    });
    expect(text).toContain("&lt;b&gt;Hack&lt;/b&gt; &amp;");
    expect(text).toContain("A&lt;B");
    expect(text).toContain("&lt;script&gt;");
    expect(text).toContain("06.12.2026, 15:00"); // store time, UTC+5
  });
});

describe("connecting a staff member through the bot", () => {
  const SECRET = "test-webhook-secret-123";
  const start = (arg: string, chatId: number) =>
    new Request("http://localhost/api/telegram/webhook", {
      method: "POST",
      headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": SECRET },
      body: JSON.stringify({ message: { text: `/start ${arg}`, chat: { id: chatId, type: "private" }, from: { first_name: "W" } } }),
    });

  beforeEach(async () => {
    await resetDb();
    process.env.TELEGRAM_WEBHOOK_SECRET = SECRET;
    process.env.SESSION_SECRET ||= "test-session-secret-0123456789";
    delete process.env.TELEGRAM_BOT_TOKEN;
  });

  it("accepts only a fresh signed link and does not add staff to the mailing list", async () => {
    const w = await staff("Warehouse", "WAREHOUSE", null, []);
    const other = await staff("Other", "MANAGER", null, []);
    const good = staffLinkPayload(w.id);
    expect(good.length).toBeLessThanOrEqual(64);
    expect(parseStaffLinkPayload(good)).toBe(w.id);
    expect(parseStaffLinkPayload(good.replace(w.id, other.id))).toBeNull();
    expect(parseStaffLinkPayload(staffLinkPayload(w.id, Date.now() - (STAFF_LINK_TTL_SECONDS + 60) * 1000))).toBeNull();

    await webhook(start(good.replace(w.id, other.id), 55));
    expect((await prisma.staffUser.findUniqueOrThrow({ where: { id: other.id } })).telegramChatId).toBeNull();

    await webhook(start(good, 77));
    const linked = await prisma.staffUser.findUniqueOrThrow({ where: { id: w.id } });
    expect(linked.telegramChatId).toBe("77");
    expect(linked.telegramNotify).toEqual(defaultNotify("WAREHOUSE"));
    expect(await prisma.telegramSubscriber.count()).toBe(0);
  });

  it("refuses links of disabled staff", async () => {
    const w = await staff("Gone", "MANAGER", null, [], false);
    await webhook(start(staffLinkPayload(w.id), 88));
    expect((await prisma.staffUser.findUniqueOrThrow({ where: { id: w.id } })).telegramChatId).toBeNull();
  });
});

describe("processing is idempotent", () => {
  beforeEach(async () => {
    await resetDb();
    calls = [];
    mode = "ok";
    process.env.TELEGRAM_BOT_TOKEN = TOKEN;
    stubTelegram();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("two parallel runs create and send each message once", async () => {
    const cat = await seedCatalog();
    await staff("Owner", "OWNER", "1001", ["ORDER_NEW"]);
    await placeOrder(cat.v("BLK", "M"));
    await Promise.all([processEvents(), processEvents()]);
    await Promise.all([deliverPending(), deliverPending()]);
    expect(await prisma.telegramMessage.count()).toBe(1);
    expect(calls).toHaveLength(1);
  });
});
