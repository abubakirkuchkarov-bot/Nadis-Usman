import { prisma } from "../db";

/**
 * Thin Telegram Bot API adapter. When TELEGRAM_BOT_TOKEN is not configured the
 * call is recorded as SKIPPED instead of pretending a message was sent.
 */
export function botConfigured(): boolean {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN);
}

export async function sendTelegram(chatId: string, text: string, type: string, opts: { html?: boolean; buttonUrl?: { text: string; url: string } } = {}) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token || !chatId) {
    await prisma.notificationLog.create({
      data: { channel: "TELEGRAM", type, target: chatId || "-", status: "SKIPPED", error: !token ? "TELEGRAM_BOT_TOKEN not set" : "no chat id", payload: { text } },
    });
    return { ok: false as const, skipped: true };
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: text.slice(0, 4000),
        parse_mode: opts.html ? "HTML" : undefined,
        disable_web_page_preview: true,
        reply_markup: opts.buttonUrl ? { inline_keyboard: [[{ text: opts.buttonUrl.text, url: opts.buttonUrl.url }]] } : undefined,
      }),
      signal: AbortSignal.timeout(8000),
    });
    const body = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string };
    const ok = res.ok && body.ok !== false;
    await prisma.notificationLog.create({
      data: { channel: "TELEGRAM", type, target: chatId, status: ok ? "SENT" : "FAILED", error: ok ? null : body.description ?? `HTTP ${res.status}`, payload: { text: text.slice(0, 500) } },
    });
    return { ok };
  } catch (e) {
    await prisma.notificationLog.create({
      data: { channel: "TELEGRAM", type, target: chatId, status: "FAILED", error: e instanceof Error ? e.message : String(e) },
    });
    return { ok: false as const };
  }
}

export function ownerChatIds(): string[] {
  return (process.env.TELEGRAM_OWNER_CHAT_IDS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function notifyOwners(text: string, type: string, buttonUrl?: { text: string; url: string }) {
  const ids = ownerChatIds();
  if (!ids.length) {
    await prisma.notificationLog.create({ data: { channel: "TELEGRAM", type, target: "owners", status: "SKIPPED", error: "TELEGRAM_OWNER_CHAT_IDS not set", payload: { text: text.slice(0, 500) } } });
    return;
  }
  await Promise.all(ids.map((id) => sendTelegram(id, text, type, { html: true, buttonUrl })));
}

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
