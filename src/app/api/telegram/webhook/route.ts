import { NextResponse } from "next/server";
import { prisma } from "@/server/db";
import { safeEqual } from "@/server/auth/tokens";
import { sendTelegram } from "@/server/telegram/bot";
import { parseAccountLinkPayload, parseStaffLinkPayload } from "@/server/telegram/link-account";
import { defaultNotify } from "@/lib/staff-notify";
import { audit } from "@/server/audit";
import { formatMoneyPlain } from "@/lib/format";
import { isLocale, tr, type Locale } from "@/lib/i18n/config";

const appUrl = () => (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");

const T = {
  ru: { hi: "Здравствуйте! Это бот NADISOSMAN. Здесь будут новинки, акции и статусы ваших заказов.\n\n/new — новинки\n/promo — действующие промокоды\n/stop — отписаться", linked: "Аккаунт привязан — статусы заказов будут приходить сюда.", stop: "Вы отписались от рассылки. Вернуться — /start", none: "Сейчас нет действующих публичных промокодов.", nonew: "Новинок пока нет.", promo: "Действующие промокоды:", newh: "Новинки:", unknown: "Команды: /new, /promo, /stop", shop: "Открыть магазин" },
  uz: { hi: "Assalomu alaykum! Bu NADISOSMAN boti. Bu yerda yangiliklar, aksiyalar va buyurtmalaringiz holati bo‘ladi.\n\n/new — yangiliklar\n/promo — amaldagi promokodlar\n/stop — obunani bekor qilish", linked: "Hisob bog‘landi — buyurtma holatlari shu yerga keladi.", stop: "Obuna bekor qilindi. Qaytish — /start", none: "Hozircha ommaviy promokodlar yo‘q.", nonew: "Hozircha yangiliklar yo‘q.", promo: "Amaldagi promokodlar:", newh: "Yangiliklar:", unknown: "Buyruqlar: /new, /promo, /stop", shop: "Do‘konni ochish" },
  en: { hi: "Hello! This is the NADISOSMAN bot: new arrivals, offers and your order updates.\n\n/new — new arrivals\n/promo — active promo codes\n/stop — unsubscribe", linked: "Account linked — order updates will arrive here.", stop: "You have unsubscribed. Come back with /start", none: "No public promo codes right now.", nonew: "No new arrivals yet.", promo: "Active promo codes:", newh: "New arrivals:", unknown: "Commands: /new, /promo, /stop", shop: "Open the shop" },
};

type Update = { message?: { text?: string; chat: { id: number; type: string }; from?: { username?: string; first_name?: string; language_code?: string } } };

export async function POST(req: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  // Telegram echoes the secret set via setWebhook in this header; without it the call is rejected.
  if (!secret || !safeEqual(req.headers.get("x-telegram-bot-api-secret-token") ?? "", secret)) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const u = (await req.json().catch(() => null)) as Update | null;
  const m = u?.message;
  if (!m?.text || m.chat.type !== "private") return NextResponse.json({ ok: true });
  const chatId = String(m.chat.id);
  const [cmd, arg] = m.text.trim().split(/\s+/, 2);
  const existing = await prisma.telegramSubscriber.findUnique({ where: { chatId } });
  const lc = m.from?.language_code;
  const locale: Locale = existing && isLocale(existing.locale) ? existing.locale : lc === "uz" ? "uz" : lc === "ru" ? "ru" : lc ? "en" : "ru";
  const t = T[locale];
  const reply = (text: string, button?: { text: string; url: string }) => sendTelegram(chatId, text, `bot.${cmd.replace(/\W/g, "")}`, { buttonUrl: button });

  switch (cmd.split("@")[0]) {
    case "/start": {
      // Staff member connecting work notifications (link from Admin → Telegram-уведомления).
      // Not added to the customer mailing list.
      if (arg?.startsWith("s_")) {
        const staffId = parseStaffLinkPayload(arg);
        const staff = staffId ? await prisma.staffUser.findUnique({ where: { id: staffId } }) : null;
        if (!staff || !staff.isActive) {
          await reply("Ссылка недействительна или устарела. Попросите владельца выдать новую в админке.");
          break;
        }
        await prisma.$transaction([
          prisma.staffUser.updateMany({ where: { telegramChatId: chatId, id: { not: staff.id } }, data: { telegramChatId: null } }),
          prisma.staffUser.update({
            where: { id: staff.id },
            data: { telegramChatId: chatId, ...(staff.telegramNotify.length ? {} : { telegramNotify: defaultNotify(staff.role) }) },
          }),
        ]);
        await audit({ staffId: staff.id, action: "staff.telegram.link", entity: "StaffUser", entityId: staff.id, data: { via: "bot" } });
        await reply(`Готово, ${staff.name}: уведомления NADISOSMAN будут приходить в этот чат. Какие именно — настраивается в админке.`);
        break;
      }
      await prisma.telegramSubscriber.upsert({
        where: { chatId },
        create: { chatId, username: m.from?.username ?? null, firstName: m.from?.first_name ?? null, locale },
        update: { subscribed: true, username: m.from?.username ?? null, firstName: m.from?.first_name ?? null },
      });
      const customerId = arg ? parseAccountLinkPayload(arg) : null;
      if (customerId) {
        await prisma.$transaction([
          prisma.customer.updateMany({ where: { telegramChatId: chatId, id: { not: customerId } }, data: { telegramChatId: null } }),
          prisma.customer.update({ where: { id: customerId }, data: { telegramChatId: chatId } }),
        ]);
        await reply(t.linked);
      } else await reply(t.hi, { text: t.shop, url: `${appUrl()}/${locale}` });
      break;
    }
    case "/id":
      // Lets a staff member find their chat id for manual setup in the admin.
      await reply(`Ваш chat id: ${chatId}`);
      break;
    case "/stop":
      await prisma.telegramSubscriber.updateMany({ where: { chatId }, data: { subscribed: false } });
      await reply(t.stop);
      break;
    case "/new": {
      const items = await prisma.product.findMany({ where: { status: "ACTIVE", isNew: true }, orderBy: { publishedAt: "desc" }, take: 5 });
      await reply(items.length ? [t.newh, ...items.map((p) => `• ${tr(p, "name", locale)} — ${formatMoneyPlain(p.price)}\n${appUrl()}/${locale}/p/${p.slug}`)].join("\n") : t.nonew);
      break;
    }
    case "/promo": {
      const now = new Date();
      const promos = await prisma.promoCode.findMany({
        where: { isActive: true, isPublic: true, AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gte: now } }] }] },
        take: 10,
      });
      const live = promos.filter((p) => p.usageLimit == null || p.usedCount < p.usageLimit);
      await reply(live.length ? [t.promo, ...live.map((p) => `• ${p.code} — ${p.type === "PERCENT" ? `−${p.value}%` : `−${formatMoneyPlain(p.value)}`}${p.minSubtotal ? ` (≥ ${formatMoneyPlain(p.minSubtotal)})` : ""}`)].join("\n") : t.none);
      break;
    }
    default:
      await reply(t.unknown);
  }
  return NextResponse.json({ ok: true });
}
