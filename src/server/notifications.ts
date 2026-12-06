import "server-only";
import { prisma, type Tx } from "./db";
import { escapeHtml, ownerChatIds, sendTelegram } from "./telegram/bot";
import { newOrderText, statusText, type OrderForMessage } from "./telegram/messages";
import { getDictionary } from "@/lib/i18n";
import { isLocale } from "@/lib/i18n/config";
import { allowedNotify, notifyForStatus, type StaffNotify } from "@/lib/staff-notify";
import type { OrderStatus } from "@/generated/prisma/enums";

/**
 * Staff and customer notifications through the store's Telegram bot.
 *
 *  1. The order change writes a NotificationEvent in the SAME transaction (recordOrderEvent),
 *     so a saved order always has its notification — even if the process stops right after.
 *  2. processEvents() turns events into TelegramMessage rows, one per recipient.
 *  3. deliverPending() sends them; failures are retried with growing pauses, then marked FAILED.
 *
 * Telegram being down never affects checkout: sending happens after the response, and the
 * cron job /api/cron/notifications picks up anything left over.
 */

const appUrl = () => (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");

export const MAX_ATTEMPTS = 8;
/** Pause before the next try, in minutes, after attempt N (1-based). */
const BACKOFF_MIN = [1, 2, 5, 10, 20, 40, 60, 120];
/** Older undelivered messages are not sent any more: the order is already being handled. */
const MAX_AGE_HOURS = 48;

const SYSTEM_NOTES: Record<string, string> = {
  "Reservation expired: payment not received in time": "Резерв истёк: оплата не поступила вовремя",
};

type OrderEventInput = { type: "order.new" | "order.status"; orderId: string; fromStatus?: OrderStatus | null; toStatus?: OrderStatus | null; actorId?: string | null; note?: string };

/** Call inside the transaction that creates or changes the order. */
export async function recordOrderEvent(tx: Tx, e: OrderEventInput) {
  await tx.notificationEvent.create({ data: { type: e.type, orderId: e.orderId, fromStatus: e.fromStatus ?? null, toStatus: e.toStatus ?? null, actorId: e.actorId ?? null, note: (e.note ?? "").slice(0, 500) } });
}

type Recipient = { chatId: string; staffId: string | null };

/** Active staff who connected Telegram, chose this type and whose role may see it; plus TELEGRAM_OWNER_CHAT_IDS. */
export async function staffRecipients(kind: StaffNotify, exceptStaffId?: string | null): Promise<Recipient[]> {
  const staff = await prisma.staffUser.findMany({
    where: { isActive: true, telegramChatId: { not: null }, telegramNotify: { has: kind } },
    select: { id: true, role: true, telegramChatId: true },
  });
  const actorChat = exceptStaffId ? (await prisma.staffUser.findUnique({ where: { id: exceptStaffId }, select: { telegramChatId: true } }))?.telegramChatId : null;
  const out: Recipient[] = staff
    .filter((s) => s.id !== exceptStaffId && allowedNotify(s.role).includes(kind))
    .map((s) => ({ chatId: s.telegramChatId!, staffId: s.id }));
  for (const chatId of ownerChatIds()) {
    if (chatId !== actorChat && !out.some((r) => r.chatId === chatId)) out.push({ chatId, staffId: null });
  }
  return out;
}

async function orderForMessage(orderId: string) {
  const o = await prisma.order.findUnique({
    where: { id: orderId },
    include: { items: { orderBy: { id: "asc" } }, customer: { select: { telegramChatId: true } } },
  });
  if (!o) return null;
  const [country, sizes] = await Promise.all([
    prisma.shippingCountry.findUnique({ where: { code: o.country }, select: { nameRu: true } }),
    prisma.size.findMany({ select: { code: true, labelRu: true } }),
  ]);
  const sizeLabel = new Map(sizes.map((s) => [s.code, s.labelRu || s.code]));
  const data: OrderForMessage = {
    ...o,
    countryName: country?.nameRu ?? o.country,
    items: o.items.map((i) => ({
      name: i.nameRu,
      color: i.colorName.split("|")[0],
      size: sizeLabel.get(i.sizeName) ?? i.sizeName,
      sku: i.variantSku,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      lineTotal: i.lineTotal,
    })),
  };
  return { order: o, data };
}

type MessageRow = { eventId: string | null; staffId: string | null; chatId: string; kind: string; text: string; buttonText: string | null; buttonUrl: string | null };

async function buildEventMessages(eventId: string): Promise<MessageRow[]> {
  const ev = await prisma.notificationEvent.findUniqueOrThrow({ where: { id: eventId } });
  const loaded = await orderForMessage(ev.orderId);
  if (!loaded) return [];
  const { order, data } = loaded;
  const button = { buttonText: "Открыть заказ", buttonUrl: `${appUrl()}/admin/orders/${order.id}` };
  const rows: MessageRow[] = [];

  if (ev.type === "order.new") {
    const text = newOrderText(data);
    for (const r of await staffRecipients("ORDER_NEW")) rows.push({ eventId, ...r, kind: "ORDER_NEW", text, ...button });
    return rows;
  }

  if (ev.type === "order.status" && ev.toStatus) {
    const to = ev.toStatus;
    const [actor, payment] = await Promise.all([
      ev.actorId ? prisma.staffUser.findUnique({ where: { id: ev.actorId }, select: { name: true } }) : null,
      to === "PAYMENT_CONFIRMED" ? prisma.payment.findFirst({ where: { orderId: order.id, status: "CONFIRMED" }, orderBy: { confirmedAt: "desc" } }) : null,
    ]);
    const kind = notifyForStatus(to);
    const text = statusText(data, {
      from: ev.fromStatus,
      to,
      at: ev.createdAt,
      by: actor?.name ?? (ev.actorId ? "сотрудник" : null),
      note: SYSTEM_NOTES[ev.note] ?? ev.note,
      payment: payment ? { method: payment.method ?? "", amount: payment.amount } : null,
    });
    for (const r of await staffRecipients(kind, ev.actorId)) rows.push({ eventId, ...r, kind, text, ...button });

    // The customer hears about their own order only if they linked the bot to their account.
    const chatId = order.customer?.telegramChatId;
    if (chatId && !rows.some((r) => r.chatId === chatId)) {
      const d = getDictionary(isLocale(order.locale) ? order.locale : "ru");
      const track = order.trackingNumber && to === "SHIPPED" ? `\n${d.orders.tracking}: ${order.trackingNumber}` : "";
      rows.push({
        eventId,
        staffId: null,
        chatId,
        kind: "CUSTOMER_STATUS",
        text: escapeHtml(`NADISOSMAN — ${order.number}\n${d.orders.status}: ${d.status[to]}${track}`),
        buttonText: d.orders.details,
        buttonUrl: `${appUrl()}/${order.locale}/order/${order.publicToken}`,
      });
    }
  }
  return rows;
}

/** Turns new order events into messages. Safe to run in parallel: duplicates are skipped by (event, chat). */
export async function processEvents(limit = 50) {
  const events = await prisma.notificationEvent.findMany({ where: { processedAt: null }, orderBy: { createdAt: "asc" }, take: limit, select: { id: true } });
  let created = 0;
  for (const { id } of events) {
    try {
      const rows = await buildEventMessages(id);
      const [res] = await prisma.$transaction([
        prisma.telegramMessage.createMany({ data: rows, skipDuplicates: true }),
        prisma.notificationEvent.update({ where: { id }, data: { processedAt: new Date() } }),
      ]);
      created += res.count;
      if (!rows.length) {
        await prisma.notificationLog.create({ data: { channel: "TELEGRAM", type: "event.no-recipients", target: "-", status: "SKIPPED", error: "no Telegram recipients for this event", payload: { eventId: id } } });
      }
    } catch (e) {
      // Left unprocessed: the next run tries again.
      console.error("[notifications] event", id, e);
    }
  }
  return { events: events.length, messages: created };
}

/** Sends due messages. Each one is leased before sending so parallel runs never send it twice. */
export async function deliverPending(limit = 40) {
  const now = new Date();
  const expired = await prisma.telegramMessage.updateMany({
    where: { status: "PENDING", createdAt: { lt: new Date(now.getTime() - MAX_AGE_HOURS * 3600_000) } },
    data: { status: "FAILED", lastError: `not delivered within ${MAX_AGE_HOURS} h` },
  });
  const due = await prisma.telegramMessage.findMany({ where: { status: "PENDING", nextAttemptAt: { lte: now } }, orderBy: { createdAt: "asc" }, take: limit });
  const out = { sent: 0, retrying: 0, failed: expired.count };
  for (const m of due) {
    const lease = await prisma.telegramMessage.updateMany({
      where: { id: m.id, status: "PENDING", nextAttemptAt: m.nextAttemptAt },
      data: { nextAttemptAt: new Date(Date.now() + 2 * 60_000), attempts: { increment: 1 } },
    });
    if (!lease.count) continue;
    const attempts = m.attempts + 1;
    const r = await sendTelegram(m.chatId, m.text, `tg.${m.kind}`, { html: true, buttonUrl: m.buttonUrl ? { text: m.buttonText ?? "Открыть", url: m.buttonUrl } : undefined });
    if (r.ok) {
      await prisma.telegramMessage.update({ where: { id: m.id }, data: { status: "SENT", sentAt: new Date(), lastError: null } });
      out.sent++;
    } else if (r.retryable && attempts < MAX_ATTEMPTS) {
      const waitMs = Math.max(BACKOFF_MIN[attempts - 1] * 60_000, (r.retryAfter ?? 0) * 1000);
      await prisma.telegramMessage.update({ where: { id: m.id }, data: { nextAttemptAt: new Date(Date.now() + waitMs), lastError: r.error ?? null } });
      out.retrying++;
    } else {
      await prisma.telegramMessage.update({ where: { id: m.id }, data: { status: "FAILED", lastError: r.error ?? "failed" } });
      out.failed++;
    }
  }
  return out;
}

/** Process events and send what is due. Never throws: used after responses and by the cron job. */
export async function flushNotifications() {
  try {
    const events = await processEvents();
    const delivery = await deliverPending();
    return { ...events, ...delivery };
  } catch (e) {
    console.error("[notifications] flush", e);
    return null;
  }
}

/** Numbers for Admin → Telegram-уведомления. */
export async function queueStats(now = new Date()) {
  const day = new Date(now.getTime() - 24 * 3600_000);
  const week = new Date(now.getTime() - 7 * 24 * 3600_000);
  const [pending, failed, sent24] = await Promise.all([
    prisma.telegramMessage.count({ where: { status: "PENDING" } }),
    prisma.telegramMessage.count({ where: { status: "FAILED", createdAt: { gte: week } } }),
    prisma.telegramMessage.count({ where: { status: "SENT", sentAt: { gte: day } } }),
  ]);
  return { pending, failed, sent24 };
}

/** Staff notification that is not tied to an order (marketing summaries). Queued like the rest. */
export async function notifyStaff(kind: StaffNotify, logType: string, text: string, button?: { text: string; url: string }) {
  const recipients = await staffRecipients(kind);
  if (!recipients.length) {
    await prisma.notificationLog.create({ data: { channel: "TELEGRAM", type: logType, target: "staff", status: "SKIPPED", error: "no Telegram recipients", payload: { text: text.slice(0, 500) } } });
    return;
  }
  await prisma.telegramMessage.createMany({
    data: recipients.map((r) => ({ eventId: null, ...r, kind, text, buttonText: button?.text ?? null, buttonUrl: button?.url ?? null })),
  });
  await deliverPending();
}
