import { prisma } from "../db";

/**
 * Thin Telegram Bot API adapter (the single bot of the store). When TELEGRAM_BOT_TOKEN is not
 * configured the call is recorded as SKIPPED instead of pretending a message was sent.
 * The token never leaves this file: it is not logged, stored or put into messages.
 */
export function botConfigured(): boolean {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN);
}

export type SendResult = {
  ok: boolean;
  skipped?: boolean;
  error?: string;
  /** Worth trying again later: network trouble, Telegram overload (429) or a 5xx. */
  retryable?: boolean;
  /** Seconds Telegram asked to wait (429). */
  retryAfter?: number;
};

/** Removes the bot token from any text (error messages can echo request URLs). */
export function scrubSecrets(s: string): string {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  return token ? s.split(token).join("***") : s;
}

/** Telegram refuses inline buttons that point to localhost or plain IPs; such links are left out. */
export function usableButtonUrl(url: string | undefined | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) return null;
    if (u.hostname === "localhost" || u.hostname.endsWith(".localhost") || /^[\d.]+$/.test(u.hostname) || u.hostname.includes(":")) return null;
    return u.toString();
  } catch {
    return null;
  }
}

export async function sendTelegram(chatId: string, text: string, type: string, opts: { html?: boolean; buttonUrl?: { text: string; url: string } } = {}): Promise<SendResult> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token || !chatId) {
    const error = !token ? "TELEGRAM_BOT_TOKEN not set" : "no chat id";
    await prisma.notificationLog.create({
      data: { channel: "TELEGRAM", type, target: chatId || "-", status: "SKIPPED", error, payload: { text: text.slice(0, 500) } },
    });
    return { ok: false, skipped: true, error, retryable: !token };
  }
  const buttonUrl = usableButtonUrl(opts.buttonUrl?.url);
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: text.slice(0, 4000),
        parse_mode: opts.html ? "HTML" : undefined,
        disable_web_page_preview: true,
        reply_markup: buttonUrl && opts.buttonUrl ? { inline_keyboard: [[{ text: opts.buttonUrl.text, url: buttonUrl }]] } : undefined,
      }),
      signal: AbortSignal.timeout(8000),
    });
    const body = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string; parameters?: { retry_after?: number } };
    const ok = res.ok && body.ok !== false;
    const error = ok ? undefined : scrubSecrets(body.description ?? `HTTP ${res.status}`);
    await prisma.notificationLog.create({
      data: { channel: "TELEGRAM", type, target: chatId, status: ok ? "SENT" : "FAILED", error: error ?? null, payload: { text: text.slice(0, 500) } },
    });
    // 400/403 (wrong chat, bot blocked, bad markup) will not fix themselves; 429 and 5xx will.
    return { ok, error, retryable: !ok && (res.status === 429 || res.status >= 500), retryAfter: body.parameters?.retry_after };
  } catch (e) {
    const error = scrubSecrets(e instanceof Error ? `${e.name}: ${e.message}` : String(e));
    await prisma.notificationLog.create({ data: { channel: "TELEGRAM", type, target: chatId, status: "FAILED", error } });
    return { ok: false, error, retryable: true };
  }
}

/** Extra chats from TELEGRAM_OWNER_CHAT_IDS (server setting). They receive every staff notification. */
export function ownerChatIds(): string[] {
  return (process.env.TELEGRAM_OWNER_CHAT_IDS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
