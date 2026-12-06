import { formatMoneyPlain } from "@/lib/format";
import { escapeHtml } from "./bot";
import type { OrderStatus } from "@/generated/prisma/enums";

/**
 * Texts of staff notifications (Telegram HTML). Pure functions: the data is loaded by
 * src/server/notifications.ts. By design they never contain the street, house or
 * apartment of the customer — only country, region and city — and never any secret.
 */

export const STATUS_RU: Record<OrderStatus, string> = {
  AWAITING_PAYMENT: "Ожидает оплаты",
  PAYMENT_UNDER_REVIEW: "Оплата проверяется",
  PAYMENT_CONFIRMED: "Оплата подтверждена",
  PROCESSING: "В обработке",
  PACKED: "Упакован",
  SHIPPED: "Отправлен",
  DELIVERED: "Доставлен",
  CANCELLED: "Отменён",
  REFUNDED: "Возврат средств",
};

const STATUS_ICON: Partial<Record<OrderStatus, string>> = {
  PAYMENT_UNDER_REVIEW: "🔎",
  PAYMENT_CONFIRMED: "✅",
  PROCESSING: "🧵",
  PACKED: "📦",
  SHIPPED: "🚚",
  DELIVERED: "🏁",
  CANCELLED: "✖️",
  REFUNDED: "↩️",
};

export function formatStoreTime(d: Date): string {
  return new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tashkent" }).format(d);
}

export type OrderForMessage = {
  number: string;
  createdAt: Date;
  status: OrderStatus;
  firstName: string;
  lastName: string;
  phone: string;
  countryName: string;
  region: string;
  city: string;
  etaMinDays: number | null;
  etaMaxDays: number | null;
  subtotal: number;
  discountTotal: number;
  promoCodeText: string | null;
  bonusUsed: number;
  shippingCost: number;
  total: number;
  reservedUntil: Date | null;
  comment: string;
  trackingNumber: string | null;
  carrier: string | null;
  items: { name: string; color: string; size: string; sku: string; quantity: number; unitPrice: number; lineTotal: number }[];
};

const MAX_ITEMS = 25;
const money = formatMoneyPlain;
const e = escapeHtml;

function eta(o: OrderForMessage) {
  if (o.etaMinDays == null && o.etaMaxDays == null) return "";
  const a = o.etaMinDays ?? o.etaMaxDays;
  const b = o.etaMaxDays ?? o.etaMinDays;
  return a === b ? ` · ${a} дн.` : ` · ${a}–${b} дн.`;
}

/** Short delivery line: place and timing, no street address. */
export function deliveryLine(o: OrderForMessage): string {
  const place = [o.countryName, o.region, o.city].filter(Boolean).map(e).join(", ");
  return `Доставка по адресу: ${place}${eta(o)} (${o.shippingCost ? money(o.shippingCost) : "бесплатно"})`;
}

export function newOrderText(o: OrderForMessage): string {
  const lines = [
    `🛍 <b>Новый заказ ${e(o.number)}</b>`,
    formatStoreTime(o.createdAt),
    "",
    `👤 ${e(`${o.firstName} ${o.lastName}`.trim())}`,
    `📞 ${e(o.phone)}`,
    "",
    "<b>Товары</b>",
  ];
  o.items.slice(0, MAX_ITEMS).forEach((it, i) => {
    lines.push(`${i + 1}. ${e(it.name)}`);
    lines.push(`    ${e(it.color)} · ${e(it.size)} · ${it.quantity} шт. × ${money(it.unitPrice)}${it.quantity > 1 ? ` = ${money(it.lineTotal)}` : ""}`);
    lines.push(`    <code>${e(it.sku)}</code>`);
  });
  if (o.items.length > MAX_ITEMS) lines.push(`… и ещё позиций: ${o.items.length - MAX_ITEMS}`);
  lines.push("", `Товары: ${money(o.subtotal)}`);
  if (o.discountTotal) lines.push(`Скидка${o.promoCodeText ? ` (${e(o.promoCodeText)})` : ""}: −${money(o.discountTotal)}`);
  if (o.bonusUsed) lines.push(`Бонусы: −${money(o.bonusUsed)}`);
  lines.push(`Доставка: ${o.shippingCost ? money(o.shippingCost) : "бесплатно"}`);
  lines.push(`<b>Итого: ${money(o.total)}</b>`, "");
  lines.push(`🚚 ${deliveryLine(o)}`);
  lines.push(`💳 Оплата через менеджера в Telegram${o.reservedUntil ? `, резерв до ${formatStoreTime(o.reservedUntil)}` : ""}`);
  if (o.comment) lines.push(`💬 ${e(o.comment.slice(0, 300))}`);
  return lines.join("\n");
}

export type StatusChange = {
  from: OrderStatus | null;
  to: OrderStatus;
  at: Date;
  by: string | null; // staff name; null = automatic
  note: string;
  payment?: { method: string; amount: number } | null;
};

export function statusText(o: OrderForMessage, c: StatusChange): string {
  const lines = [
    `${STATUS_ICON[c.to] ?? "🔄"} <b>${e(o.number)}: ${STATUS_RU[c.to]}</b>`,
    `${c.from ? `${STATUS_RU[c.from]} → ` : ""}${STATUS_RU[c.to]} · ${formatStoreTime(c.at)}`,
    `${c.by ? `Изменил(а): ${e(c.by)}` : "Автоматически"}`,
    "",
    `👤 ${e(`${o.firstName} ${o.lastName}`.trim())} · ${e(o.phone)}`,
    `Сумма: <b>${money(o.total)}</b> · позиций: ${o.items.reduce((s, i) => s + i.quantity, 0)}`,
  ];
  if (c.payment) lines.push(`💳 Получено: ${money(c.payment.amount)} (${e(c.payment.method)})`);
  if (c.to === "PAYMENT_CONFIRMED" || c.to === "PROCESSING" || c.to === "PACKED") {
    lines.push("", "<b>Собрать</b>");
    for (const it of o.items.slice(0, MAX_ITEMS)) lines.push(`• ${e(it.name)} — ${e(it.color)} / ${e(it.size)} × ${it.quantity} (<code>${e(it.sku)}</code>)`);
    lines.push(`🚚 ${deliveryLine(o)}`);
  }
  if (c.to === "SHIPPED" && (o.trackingNumber || o.carrier)) lines.push(`Трек: ${e([o.carrier, o.trackingNumber].filter(Boolean).join(" · "))}`);
  if (c.note) lines.push(`📝 ${e(c.note.slice(0, 300))}`);
  return lines.join("\n");
}
