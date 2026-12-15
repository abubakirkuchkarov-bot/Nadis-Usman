/**
 * Connects the shop's Telegram bot to the PRODUCTION site. Run by the owner: npm run telegram:production
 * Takes TELEGRAM_BOT_TOKEN and TELEGRAM_BOT_USERNAME from the local .env, stores them on Vercel, redeploys,
 * registers the webhook and connects the owner's Telegram chat (the one already connected locally).
 * Needs `vercel login` and the linked project. Never prints the token. Safe to run again.
 */
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { parse } from "dotenv";
import { PrismaClient } from "../src/generated/prisma/client";
import { defaultNotify } from "../src/lib/staff-notify";

/** APP_URL is a hidden variable on Vercel and cannot be read back. With a new domain: npm run telegram:production -- https://domain */
const site = (process.argv[2] ?? "https://nadisosman.vercel.app").replace(/\/$/, "");
const local = parse(readFileSync(".env"));
const token = local.TELEGRAM_BOT_TOKEN;

async function telegram<T>(method: string, body: object = {}): Promise<T> {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  }).catch(() => {
    throw new Error("Telegram не отвечает. Проверьте интернет и запустите ещё раз.");
  });
  const data = (await res.json()) as { ok: boolean; result: T; description?: string };
  if (!data.ok) throw new Error(`Telegram: ${data.description}`);
  return data.result;
}

function productionEnv(): Record<string, string> {
  const dir = mkdtempSync(path.join(tmpdir(), "nds-"));
  try {
    const file = path.join(dir, "env");
    execSync(`vercel env pull "${file}" --environment=production --yes`, { stdio: "ignore" });
    return parse(readFileSync(file));
  } catch {
    throw new Error("Vercel не отвечает. Выполните: vercel login");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The value goes through stdin, so it is not visible in the process list. */
function setEnv(name: string, value: string, secret: boolean) {
  execSync(`vercel env add ${name} production --force --yes ${secret ? "--sensitive" : "--no-sensitive"}`, { input: value, stdio: ["pipe", "ignore", "ignore"] });
}

const db = (url: string) => new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

/** Chat of the owner connected to the local copy of the shop, if that database is running. */
async function localOwnerChat() {
  if (!local.DATABASE_URL) return null;
  const prisma = db(local.DATABASE_URL);
  try {
    return (await prisma.staffUser.findFirst({ where: { role: "OWNER", isActive: true, telegramChatId: { not: null } } }))?.telegramChatId ?? null;
  } catch {
    return null;
  } finally {
    await prisma.$disconnect();
  }
}

async function main() {
  if (!token) throw new Error("В файле .env нет TELEGRAM_BOT_TOKEN");
  const bot = await telegram<{ username: string }>("getMe");
  console.log(`1/5 Бот найден: @${bot.username}`);

  const env = productionEnv();
  if (!env.DATABASE_URL?.startsWith("postgres")) throw new Error("Не удалось получить адрес базы с Vercel");
  if (!site.startsWith("https://")) throw new Error("Адрес сайта должен начинаться с https://");

  const secret = randomBytes(32).toString("hex");
  setEnv("TELEGRAM_BOT_TOKEN", token, true);
  setEnv("TELEGRAM_BOT_USERNAME", bot.username, false);
  setEnv("TELEGRAM_WEBHOOK_SECRET", secret, true);
  console.log("2/5 Настройки бота сохранены на Vercel");

  console.log("3/5 Обновляю сайт, это займёт 2–4 минуты. Не закрывайте окно…");
  execSync("vercel deploy --prod --yes", { stdio: "ignore" });

  await telegram("setWebhook", { url: `${site}/api/telegram/webhook`, secret_token: secret, allowed_updates: ["message"] });
  console.log(`4/5 Бот связан с сайтом ${site}`);

  const prisma = db(env.DATABASE_URL);
  try {
    const owners = await prisma.staffUser.findMany({ where: { role: "OWNER", isActive: true }, orderBy: { createdAt: "asc" } });
    let chatId = owners.find((o) => o.telegramChatId)?.telegramChatId ?? null;
    if (!chatId && owners.length) {
      chatId = await localOwnerChat();
      if (chatId) {
        const o = owners[0];
        await prisma.staffUser.update({ where: { id: o.id }, data: { telegramChatId: chatId, ...(o.telegramNotify.length ? {} : { telegramNotify: defaultNotify(o.role) }) } });
      }
    }
    if (!chatId) {
      console.log(`5/5 Осталось подключить вас: ${site}/admin/notifications → «Настроить» → откройте ссылку и нажмите «Старт».`);
      return;
    }
    await telegram("sendMessage", { chat_id: chatId, text: "✅ NADISOSMAN: сайт подключён. Новые заказы с сайта будут приходить сюда." });
    console.log("5/5 Готово: вам в Telegram пришло сообщение от бота.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(`Ошибка: ${e instanceof Error ? e.message.split("\n")[0] : e}`);
  process.exitCode = 1;
});
