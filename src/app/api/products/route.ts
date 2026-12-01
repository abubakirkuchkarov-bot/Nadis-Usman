import { route } from "@/server/api";
import { productCardsByIds } from "@/server/catalog";
import { isLocale, defaultLocale } from "@/lib/i18n/config";

/** Public product cards by id (used by the wishlist page for guests). */
export const GET = route(async (req) => {
  const p = new URL(req.url).searchParams;
  const ids = (p.get("ids") ?? "").split(",").filter(Boolean).slice(0, 100);
  const l = p.get("locale");
  return { items: await productCardsByIds(ids, isLocale(l) ? l : defaultLocale) };
});
