import "server-only";
import { prisma } from "./db";
import { escapeHtml, notifyOwners, sendTelegram } from "./telegram/bot";
import { formatMoneyPlain } from "@/lib/format";
import { getDictionary } from "@/lib/i18n";
import { isLocale } from "@/lib/i18n/config";
import type { OrderStatus } from "@/generated/prisma/enums";

const appUrl = () => (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");

export async function notifyNewOrder(orderId: string) {
  const o = await prisma.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!o) return;
  const items = o.items.map((i) => `• ${escapeHtml(i.nameRu)} — ${escapeHtml(i.colorName.split("|")[0])} / ${escapeHtml(i.sizeName)} × ${i.quantity} (${escapeHtml(i.variantSku)})`).join("\n");
  const text = [
    `🛍 <b>Новый заказ ${o.number}</b>`,
    `Сумма: <b>${formatMoneyPlain(o.total)}</b>`,
    `Клиент: ${escapeHtml(o.firstName)} ${escapeHtml(o.lastName)}, ${escapeHtml(o.phone)}`,
    `Доставка: ${escapeHtml([o.country, o.region, o.city].join(", "))}`,
    "",
    items,
    o.comment ? `\nКомментарий: ${escapeHtml(o.comment)}` : "",
    "\nСтатус: ожидает оплаты (клиент направлен в Telegram).",
  ].join("\n");
  await notifyOwners(text, "order.new", { text: "Открыть в админке", url: `${appUrl()}/admin/orders/${o.id}` });
}

export async function notifyStatusChange(orderId: string, to: OrderStatus) {
  const o = await prisma.order.findUnique({ where: { id: orderId }, include: { customer: { select: { telegramChatId: true } } } });
  if (!o) return;
  const ru = getDictionary("ru");
  await notifyOwners(`Заказ <b>${o.number}</b>: ${escapeHtml(ru.status[to])}`, "order.status");
  const chatId = o.customer?.telegramChatId;
  if (chatId) {
    const d = getDictionary(isLocale(o.locale) ? o.locale : "ru");
    const track = o.trackingNumber && to === "SHIPPED" ? `\n${d.orders.tracking}: ${o.trackingNumber}` : "";
    await sendTelegram(chatId, `NADISOSMAN — ${o.number}\n${d.orders.status}: ${d.status[to]}${track}`, "customer.status", {
      buttonUrl: { text: d.orders.details, url: `${appUrl()}/${o.locale}/order/${o.publicToken}` },
    });
  }
}
