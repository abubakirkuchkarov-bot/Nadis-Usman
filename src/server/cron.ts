import "server-only";
import { safeEqual } from "./auth/tokens";

/** Scheduled routes are public URLs, so every call must carry `Authorization: Bearer $CRON_SECRET`. */
export function cronAuthorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  return safeEqual(req.headers.get("authorization") ?? "", `Bearer ${secret}`);
}
