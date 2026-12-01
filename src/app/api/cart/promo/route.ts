import { z } from "zod";
import { route, parseJson } from "@/server/api";
import { loadCart, setCartPromo } from "@/server/cart";
import { isLocale, defaultLocale } from "@/lib/i18n/config";
import { enforceRateLimit } from "@/server/rate-limit";
import { clientIp } from "@/server/auth/staff";

export const POST = route(async (req) => {
  await enforceRateLimit(`promo:${await clientIp()}`, 20, 600); // slows down code guessing
  const { code, locale } = await parseJson(req, z.object({ code: z.string().trim().max(40).nullable(), locale: z.string().optional() }));
  await setCartPromo(code || null);
  const cart = await loadCart(isLocale(locale) ? locale : defaultLocale);
  if (code && cart.promoError) {
    await setCartPromo(null);
    return Response.json({ ...cart, promoCode: null, discount: 0, error: cart.promoError }, { status: 422 });
  }
  return cart;
});
