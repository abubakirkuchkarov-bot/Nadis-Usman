import { formatMoneyPlain } from "@/lib/format";

export type TelegramOrderInfo = {
  number: string;
  total: number;
  locale: string;
  items: { name: string; color: string; size: string; sku: string; quantity: number }[];
};

const TEXT = {
  ru: { hello: "Здравствуйте! Хочу оплатить заказ NADISOSMAN.", number: "Номер заказа", items: "Товары", sku: "Артикул", qty: "шт.", sum: "Сумма", ask: "Пожалуйста, отправьте доступные способы оплаты.", more: "и ещё позиций" },
  uz: { hello: "Assalomu alaykum! NADISOSMAN buyurtmasini to‘lamoqchiman.", number: "Buyurtma raqami", items: "Mahsulotlar", sku: "Artikul", qty: "dona", sum: "Summa", ask: "Iltimos, mavjud to‘lov usullarini yuboring.", more: "va yana pozitsiyalar" },
  en: { hello: "Hello! I would like to pay for my NADISOSMAN order.", number: "Order number", items: "Items", sku: "SKU", qty: "pcs", sum: "Total", ask: "Please send the available payment methods.", more: "and more items" },
} as const;

const MAX_ITEMS_IN_MESSAGE = 15;

/**
 * Builds the prepared Telegram message from the real order. Contains no address
 * or phone: only order number, items, SKUs and the total.
 */
export function buildTelegramMessage(order: TelegramOrderInfo): string {
  const t = TEXT[(order.locale as keyof typeof TEXT) in TEXT ? (order.locale as keyof typeof TEXT) : "ru"];
  const lines = [t.hello, `${t.number}: ${order.number}`, `${t.items}:`];
  for (const it of order.items.slice(0, MAX_ITEMS_IN_MESSAGE)) {
    lines.push(`${it.name} — ${it.color} / ${it.size}${it.quantity > 1 ? ` × ${it.quantity} ${t.qty}` : ""}`);
    lines.push(`${t.sku}: ${it.sku}`);
  }
  if (order.items.length > MAX_ITEMS_IN_MESSAGE) lines.push(`… ${t.more}: ${order.items.length - MAX_ITEMS_IN_MESSAGE}`);
  lines.push(`${t.sum}: ${formatMoneyPlain(order.total)}`);
  lines.push(t.ask);
  return lines.join("\n");
}

export function telegramUsername(): string {
  return (process.env.TELEGRAM_MANAGER_USERNAME || "nadisosman").replace(/^@/, "");
}

export function telegramChatUrl(username = telegramUsername()): string {
  return `https://t.me/${encodeURIComponent(username)}`;
}

/** t.me deep link that opens a chat with the manager and pre-fills the message. The user still has to press Send. */
export function telegramPaymentUrl(order: TelegramOrderInfo, username = telegramUsername()): string {
  return `${telegramChatUrl(username)}?text=${encodeURIComponent(buildTelegramMessage(order))}`;
}
