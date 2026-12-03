"use server";

import { tk } from "@/lib/admin-i18n";
import { z } from "zod";
import { after } from "next/server";
import { adminAction, zf } from "@/server/admin-action";
import { prisma } from "@/server/db";
import { botConfigured, sendTelegram } from "@/server/telegram/bot";
import { AppError } from "@/server/errors";

export const markAlertContacted = adminAction(
  "marketing.edit",
  z.object({ id: z.string() }),
  async (i) => {
    await prisma.stockNotification.update({ where: { id: i.id }, data: { notifiedAt: new Date() } });
    return { ok: true, message: tk("Отмечено") };
  },
  { action: "stock_alert.contacted", entity: "StockNotification" },
);

/** Sends a message to everyone who started the Telegram bot and did not unsubscribe (/stop). */
export const telegramBroadcast = adminAction(
  "marketing.edit",
  z.object({ text: zf.req(3500), locale: z.enum(["all", "ru", "uz", "en"]), buttonText: zf.str(40), buttonUrl: zf.str(300) }),
  async (i, _staff, t) => {
    if (!botConfigured()) throw new AppError(tk("Telegram-бот не настроен: задайте TELEGRAM_BOT_TOKEN"), 422);
    if (i.buttonUrl && !/^https:\/\//.test(i.buttonUrl)) throw new AppError(tk("Ссылка кнопки должна начинаться с https://"), 422);
    const subs = await prisma.telegramSubscriber.findMany({ where: { subscribed: true, ...(i.locale !== "all" ? { locale: i.locale } : {}) }, select: { chatId: true } });
    if (!subs.length) return { ok: false, error: tk("Нет подписчиков бота") };
    const button = i.buttonText && i.buttonUrl ? { text: i.buttonText, url: i.buttonUrl } : undefined;
    after(async () => {
      for (const s of subs) {
        await sendTelegram(s.chatId, i.text, "broadcast", { buttonUrl: button });
        await new Promise((res) => setTimeout(res, 50)); // stay under Telegram's ~30 msg/s limit
      }
    });
    return { ok: true, message: t("Рассылка запущена: {n} получателей. Результаты — в журнале уведомлений ниже.", { n: subs.length }) };
  },
  { action: "telegram.broadcast", entity: "TelegramSubscriber" },
);
