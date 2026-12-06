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

/**
 * Staff link: t.me/<bot>?start=s_<staffId>_<issued, base36 seconds>_<sig>. Order notifications
 * carry customer names and phones, so the link expires after STAFF_LINK_TTL and is signed.
 */
export const STAFF_LINK_TTL_SECONDS = 24 * 3600;

function staffSig(staffId: string, issued: string) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is not set");
  return createHmac("sha256", secret).update(`tg-staff:${staffId}:${issued}`).digest("base64url").slice(0, 16);
}

export function staffLinkPayload(staffId: string, now = Date.now()) {
  const issued = Math.floor(now / 1000).toString(36);
  return `s_${staffId}_${issued}_${staffSig(staffId, issued)}`;
}

export function parseStaffLinkPayload(payload: string, now = Date.now()): string | null {
  const m = /^s_([a-z0-9]{20,32})_([a-z0-9]{5,8})_([A-Za-z0-9_-]{16})$/.exec(payload);
  if (!m) return null;
  const age = now / 1000 - parseInt(m[2], 36);
  if (!(age >= -60 && age <= STAFF_LINK_TTL_SECONDS)) return null;
  return safeEqual(m[3], staffSig(m[1], m[2])) ? m[1] : null;
}

export function botUsername(): string | null {
  return process.env.TELEGRAM_BOT_USERNAME?.replace(/^@/, "") || null;
}
