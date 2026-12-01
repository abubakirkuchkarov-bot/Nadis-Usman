import "server-only";
import { createHmac } from "node:crypto";
import { safeEqual } from "../auth/tokens";

/**
 * Deep-link payload for t.me/<bot>?start=<payload> that ties a Telegram chat to a
 * customer account. Signed with SESSION_SECRET so it cannot be forged for another customer.
 * Telegram allows up to 64 chars of [A-Za-z0-9_-].
 */
function sig(customerId: string) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is not set");
  return createHmac("sha256", secret).update(`tg-link:${customerId}`).digest("base64url").slice(0, 16);
}

export function accountLinkPayload(customerId: string) {
  return `c_${customerId}_${sig(customerId)}`;
}

export function parseAccountLinkPayload(payload: string): string | null {
  const m = /^c_([a-z0-9]{20,32})_([A-Za-z0-9_-]{16})$/.exec(payload);
  if (!m) return null;
  return safeEqual(m[2], sig(m[1])) ? m[1] : null;
}

export function botUsername(): string | null {
  return process.env.TELEGRAM_BOT_USERNAME?.replace(/^@/, "") || null;
}
