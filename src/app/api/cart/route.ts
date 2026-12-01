import { z } from "zod";
import { route, parseJson } from "@/server/api";
import { loadCart, removeCartLine, setCartQuantity } from "@/server/cart";
import { isLocale, defaultLocale } from "@/lib/i18n/config";
import { enforceRateLimit } from "@/server/rate-limit";
import { clientIp } from "@/server/auth/staff";

const loc = (req: Request) => {
  const l = new URL(req.url).searchParams.get("locale");
  return isLocale(l) ? l : defaultLocale;
};
const body = z.object({ variantId: z.string().min(1).max(40), quantity: z.coerce.number().int().min(0).max(99) });

export const GET = route(async (req) => loadCart(loc(req)));

export const POST = route(async (req) => {
  await enforceRateLimit(`cart:${await clientIp()}`, 120, 60);
  const b = await parseJson(req, body);
  await setCartQuantity(b.variantId, Math.max(1, b.quantity), "add");
  return loadCart(loc(req));
});

export const PATCH = route(async (req) => {
  const b = await parseJson(req, body);
  await setCartQuantity(b.variantId, b.quantity, "set");
  return loadCart(loc(req));
});

export const DELETE = route(async (req) => {
  const variantId = new URL(req.url).searchParams.get("variantId");
  if (variantId) await removeCartLine(variantId);
  return loadCart(loc(req));
});
