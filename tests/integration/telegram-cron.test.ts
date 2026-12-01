import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import { POST as webhook } from "@/app/api/telegram/webhook/route";
import { GET as expireCron } from "@/app/api/cron/expire-reservations/route";
import { accountLinkPayload, parseAccountLinkPayload } from "@/server/telegram/link-account";
import { resetDb } from "../support/db";

const SECRET = "test-webhook-secret-123";
const update = (text: string, chatId = 777) =>
  new Request("http://localhost/api/telegram/webhook", {
    method: "POST",
    headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": SECRET },
    body: JSON.stringify({ message: { text, chat: { id: chatId, type: "private" }, from: { first_name: "Malika", language_code: "uz" } } }),
  });

describe("telegram webhook", () => {
  beforeEach(async () => {
    await resetDb();
    process.env.TELEGRAM_WEBHOOK_SECRET = SECRET;
    process.env.SESSION_SECRET ||= "test-session-secret-0123456789";
    delete process.env.TELEGRAM_BOT_TOKEN;
  });

  it("rejects calls without the secret header", async () => {
    const res = await webhook(new Request("http://localhost/x", { method: "POST", body: "{}" }));
    expect(res.status).toBe(401);
  });

  it("subscribes on /start (language from Telegram) and unsubscribes on /stop", async () => {
    expect((await webhook(update("/start"))).status).toBe(200);
    let s = await prisma.telegramSubscriber.findUniqueOrThrow({ where: { chatId: "777" } });
    expect(s.subscribed).toBe(true);
    expect(s.locale).toBe("uz");
    await webhook(update("/stop"));
    s = await prisma.telegramSubscriber.findUniqueOrThrow({ where: { chatId: "777" } });
    expect(s.subscribed).toBe(false);
    // With no bot token the reply is logged as SKIPPED, never reported as sent.
    expect(await prisma.notificationLog.count({ where: { status: "SENT" } })).toBe(0);
  });

  it("links a customer only with a valid signed payload", async () => {
    const c = await prisma.customer.create({ data: { firstName: "A", phone: "+998901234567" } });
    const other = await prisma.customer.create({ data: { firstName: "B", phone: "+998901234568" } });
    const good = accountLinkPayload(c.id);
    expect(parseAccountLinkPayload(good)).toBe(c.id);
    const forged = good.replace(c.id, other.id);
    expect(parseAccountLinkPayload(forged)).toBeNull();

    await webhook(update(`/start ${forged}`, 1));
    expect((await prisma.customer.findUniqueOrThrow({ where: { id: other.id } })).telegramChatId).toBeNull();
    await webhook(update(`/start ${good}`, 2));
    expect((await prisma.customer.findUniqueOrThrow({ where: { id: c.id } })).telegramChatId).toBe("2");
  });
});

describe("cron auth", () => {
  it("requires the bearer CRON_SECRET", async () => {
    process.env.CRON_SECRET = "cron-secret-for-tests-0123";
    expect((await expireCron(new Request("http://localhost/api/cron/expire-reservations"))).status).toBe(401);
    const ok = await expireCron(new Request("http://localhost/api/cron/expire-reservations", { headers: { authorization: "Bearer cron-secret-for-tests-0123" } }));
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ ok: true });
  });
});
