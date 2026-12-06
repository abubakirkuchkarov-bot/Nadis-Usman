import "server-only";
import { prisma } from "./db";
import { escapeHtml, sendTelegram } from "./telegram/bot";
import { notifyStaff } from "./notifications";
import { getDictionary } from "@/lib/i18n";
import { isLocale, tr } from "@/lib/i18n/config";

const appUrl = () => (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");

const BACK_TEXT = {
  ru: (n: string) => `Снова в наличии: ${n}`,
  uz: (n: string) => `Yana sotuvda: ${n}`,
  en: (n: string) => `Back in stock: ${n}`,
};

/**
 * Called when a variant goes from 0 to >0. Subscribers whose account is linked
 * to the Telegram bot get a message; the rest stay "pending" in the admin
 * (Marketing → Stock alerts) for the manager to contact manually, and owners
 * get a summary. Nothing is marked as notified unless a message really went out.
 */
export async function notifyBackInStock(variantId: string) {
  const subs = await prisma.stockNotification.findMany({
    where: { variantId, notifiedAt: null },
    include: { customer: { select: { telegramChatId: true } }, variant: { include: { product: true, color: true, size: true } } },
  });
  if (!subs.length) return { sent: 0, pending: 0 };
  let sent = 0;
  const v = subs[0].variant;
  for (const s of subs) {
    const chatId = s.customer?.telegramChatId;
    if (!chatId) continue;
    const loc = isLocale(s.locale) ? s.locale : "ru";
    const name = `${tr(v.product, "name", loc)} — ${tr(v.color, "name", loc)} / ${v.size.code}`;
    const res = await sendTelegram(chatId, BACK_TEXT[loc](name), "stock.back", {
      buttonUrl: { text: getDictionary(loc).common.addToCart, url: `${appUrl()}/${loc}/p/${v.product.slug}?color=${v.color.code}&size=${v.size.code}` },
    });
    if (res.ok) {
      sent++;
      await prisma.stockNotification.update({ where: { id: s.id }, data: { notifiedAt: new Date() } });
    }
  }
  const pending = subs.length - sent;
  if (pending) {
    await notifyStaff(
      "MARKETING",
      "stock.back.pending",
      `📦 Снова в наличии <b>${escapeHtml(v.sku)}</b> (${escapeHtml(v.product.nameRu)}). Ждут уведомления: ${pending}. Свяжитесь с ними вручную.`,
      { text: "Открыть список", url: `${appUrl()}/admin/marketing?tab=stock` },
    );
  }
  return { sent, pending };
}

/**
 * Abandoned carts: carts with items, untouched for `hours`, not converted and
 * not yet reported. Customers with a linked Telegram get a reminder; owners get
 * a summary of the rest. Returns counts for the cron log.
 */
export async function processAbandonedCarts(hours = 3) {
  const cutoff = new Date(Date.now() - hours * 3600_000);
  const carts = await prisma.cart.findMany({
    where: { updatedAt: { lt: cutoff, gt: new Date(Date.now() - 14 * 86400_000) }, abandonedNotifiedAt: null, items: { some: {} } },
    include: { customer: { select: { telegramChatId: true, firstName: true, phone: true } }, items: { include: { variant: { include: { product: true } } } } },
    take: 200,
  });
  let reminded = 0;
  for (const c of carts) {
    const chatId = c.customer?.telegramChatId;
    if (chatId) {
      const res = await sendTelegram(chatId, "NADISOSMAN: товары ждут вас в корзине / Savatchangizda mahsulotlar kutmoqda", "cart.abandoned", {
        buttonUrl: { text: "🛍", url: `${appUrl()}/ru/cart` },
      });
      if (res.ok) reminded++;
    }
    await prisma.cart.update({ where: { id: c.id }, data: { abandonedNotifiedAt: new Date() } });
  }
  const known = carts.filter((c) => c.customer && !c.customer.telegramChatId);
  if (known.length) {
    const lines = known.slice(0, 20).map((c) => `• ${escapeHtml(c.customer!.firstName ?? "")} ${escapeHtml(c.customer!.phone ?? "")} — ${c.items.length} поз.`);
    await notifyStaff("MARKETING", "cart.abandoned.summary", `🛒 Брошенные корзины (${known.length}):\n${lines.join("\n")}`, { text: "Открыть", url: `${appUrl()}/admin/marketing?tab=carts` });
  }
  return { found: carts.length, reminded };
}
