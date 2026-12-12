import { z } from "zod";

/** Address, map point and opening hours of the shop. Stored as JSON in the "store.location" setting. */
const range = z.string().regex(/^\d{2}:\d{2}–\d{2}:\d{2}$/).or(z.literal(""));

export const locationSchema = z.object({
  addressRu: z.string(), addressUz: z.string(), addressEn: z.string(),
  landmarkRu: z.string(), landmarkUz: z.string(), landmarkEn: z.string(),
  lat: z.number().nullable(), lon: z.number().nullable(),
  /** Monday first; "" = closed that day. */
  hours: z.array(range).length(7),
});
export type StoreLocation = z.infer<typeof locationSchema>;

/** Broken or empty JSON → null, so the shop never fails because of this block. */
export function readLocation(raw: unknown): StoreLocation | null {
  if (typeof raw !== "string" || !raw) return null;
  try {
    const r = locationSchema.safeParse(JSON.parse(raw));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

const NUM = String.raw`(-?\d{1,3}(?:\.\d+)?)`;

/**
 * Reads a map point from "41.311, 69.279" or from a full Yandex / Google Maps link.
 * Yandex writes longitude first, Google and plain text write latitude first.
 */
export function parsePoint(input: string): { lat: number; lon: number } | null {
  let s = input.trim();
  try { s = decodeURIComponent(s); } catch { /* keep the text as typed */ }
  const pick = (re: RegExp, lonFirst = false) => {
    const m = s.match(re);
    if (!m) return null;
    const [a, b] = [Number(m[1]), Number(m[2])];
    const p = lonFirst ? { lat: b, lon: a } : { lat: a, lon: b };
    return Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 ? p : null;
  };
  if (/^https?:\/\//i.test(s)) {
    if (/^https?:\/\/([\w-]+\.)*yandex\.[a-z.]+\//i.test(s)) {
      // The marked place wins over the centre of the visible map.
      return pick(new RegExp(`whatshere\\[point\\]=${NUM},${NUM}`), true)
        ?? pick(new RegExp(`[?&]pt=${NUM},${NUM}`), true)
        ?? pick(new RegExp(`poi\\[point\\]=${NUM},${NUM}`), true)
        ?? pick(new RegExp(`[?&]ll=${NUM},${NUM}`), true);
    }
    return pick(new RegExp(`!3d${NUM}!4d${NUM}`))
      ?? pick(new RegExp(`[?&](?:q|query|destination)=${NUM},\\s*${NUM}`))
      ?? pick(new RegExp(`@${NUM},${NUM}`));
  }
  return pick(new RegExp(`^${NUM}\\s*[,;\\s]\\s*${NUM}$`));
}

/** "10:00-22:00", "10-22", "9:30 – 18" → "10:00–22:00". "" = closed, null = not understood. */
export function parseHours(input: string): string | null {
  const s = input.trim();
  if (!s) return "";
  const m = s.match(/^(\d{1,2})(?:[:.](\d{2}))?\s*[-–—]\s*(\d{1,2})(?:[:.](\d{2}))?$/);
  if (!m) return null;
  const from = Number(m[1]) * 60 + Number(m[2] ?? 0);
  const to = Number(m[3]) * 60 + Number(m[4] ?? 0);
  if (Number(m[2] ?? 0) > 59 || Number(m[4] ?? 0) > 59 || to > 1440 || from >= to) return null;
  const f = (v: number) => `${String(Math.floor(v / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}`;
  return `${f(from)}–${f(to)}`;
}

/** Today's weekday (Monday = 0) and whether the shop is open, in Tashkent time (UTC+5, no DST). */
export function openState(hours: string[], now = new Date()): { today: number; open: boolean } {
  const local = new Date(now.getTime() + 5 * 3600_000);
  const today = (local.getUTCDay() + 6) % 7;
  const m = hours[today]?.match(/^(\d{2}):(\d{2})–(\d{2}):(\d{2})$/);
  if (!m) return { today, open: false };
  const t = local.getUTCHours() * 60 + local.getUTCMinutes();
  return { today, open: t >= Number(m[1]) * 60 + Number(m[2]) && t < Number(m[3]) * 60 + Number(m[4]) };
}

export function routeLinks(p: { lat: number; lon: number }) {
  return {
    place: `https://yandex.uz/maps/?pt=${p.lon},${p.lat}&z=17`,
    yandex: `https://yandex.uz/maps/?rtext=~${p.lat},${p.lon}&rtt=auto`,
    google: `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}`,
  };
}
