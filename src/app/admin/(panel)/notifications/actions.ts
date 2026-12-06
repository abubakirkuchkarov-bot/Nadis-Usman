"use server";

import { z } from "zod";
import { tk } from "@/lib/admin-i18n";
import { adminAction, zf } from "@/server/admin-action";
import { prisma } from "@/server/db";
import { AppError } from "@/server/errors";
import { botConfigured, sendTelegram } from "@/server/telegram/bot";
import { deliverPending, flushNotifications } from "@/server/notifications";
import { allowedNotify, CHAT_ID_RE, isStaffNotify } from "@/lib/staff-notify";

/** Chat id and notification types of one staff member. Only types their role may see are kept. */
export const saveRecipient = adminAction(
  "staff.edit",
  z.object({ id: z.string(), chatId: zf.str(25), notify: zf.ids() }),
  async (i) => {
    const staff = await prisma.staffUser.findUniqueOrThrow({ where: { id: i.id } });
    const chatId = i.chatId.replace(/\s/g, "");
    if (chatId && !CHAT_ID_RE.test(chatId)) throw new AppError(tk("Chat id — это число, например 123456789. Его показывает бот по команде /id."), 422);
    const allowed = allowedNotify(staff.role);
    const notify = i.notify.filter((k) => isStaffNotify(k) && allowed.includes(k));
    await prisma.staffUser.update({ where: { id: staff.id }, data: { telegramChatId: chatId || null, telegramNotify: notify } });
    return { ok: true, message: chatId ? tk("Сохранено") : tk("Telegram отключён для этого сотрудника") };
  },
  { action: "staff.telegram", entity: "StaffUser" },
);

/** Sends a test message right away (not through the queue) so the result is visible immediately. */
export const sendTest = adminAction(
  "staff.edit",
  z.object({ id: z.string() }),
  async (i) => {
    if (!botConfigured()) throw new AppError(tk("Telegram-бот не настроен: задайте TELEGRAM_BOT_TOKEN"), 422);
    const staff = await prisma.staffUser.findUniqueOrThrow({ where: { id: i.id } });
    if (!staff.telegramChatId) throw new AppError(tk("Сначала укажите chat id или подключите сотрудника через бота"), 422);
    const r = await sendTelegram(staff.telegramChatId, `✅ NADISOSMAN: тестовое уведомление для ${staff.name}. Если вы видите это сообщение, всё подключено.`, "staff.test");
    if (!r.ok) throw new AppError(`${tk("Telegram не принял сообщение:")}\n${r.error ?? ""}`, 502);
    return { ok: true, message: tk("Тестовое сообщение отправлено") };
  },
  { action: "staff.telegram.test", entity: "StaffUser" },
);

/** Puts a message back into the queue and tries to send it now. */
export const retryMessage = adminAction(
  "staff.edit",
  z.object({ id: z.string() }),
  async (i) => {
    // createdAt restarts the 48-hour delivery window: a person chose to send it again.
    await prisma.telegramMessage.update({ where: { id: i.id }, data: { status: "PENDING", attempts: 0, nextAttemptAt: new Date(), lastError: null, createdAt: new Date() } });
    const r = await deliverPending();
    return { ok: true, message: r.sent ? tk("Отправлено") : tk("Поставлено в очередь") };
  },
  { action: "notifications.retry", entity: "TelegramMessage" },
);

export const flushNow = adminAction(
  "staff.edit",
  z.object({}),
  async (_i, _staff, t) => {
    const r = await flushNotifications();
    if (!r) throw new AppError(tk("Ошибка сервера. Попробуйте ещё раз."), 500);
    return { ok: true, message: t("Отправлено: {sent} · ждут повтора: {retrying} · не доставлено: {failed}", { sent: r.sent, retrying: r.retrying, failed: r.failed }) };
  },
  { action: "notifications.flush", entity: "TelegramMessage" },
);
