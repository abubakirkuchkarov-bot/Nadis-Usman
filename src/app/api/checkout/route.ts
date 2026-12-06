import { cookies } from "next/headers";
import { after } from "next/server";
import { route } from "@/server/api";
import { createOrder } from "@/server/orders/create";
import { currentCartId, clearCart } from "@/server/cart";
import { getCustomer } from "@/server/auth/customer";
import { prisma } from "@/server/db";
import { Errors } from "@/server/errors";
import { enforceRateLimit } from "@/server/rate-limit";
import { clientIp } from "@/server/auth/staff";
import { checkoutSchema, fieldErrors } from "@/lib/validation";
import { flushNotifications } from "@/server/notifications";

export const POST = route(async (req) => {
  await enforceRateLimit(`checkout:${await clientIp()}`, 10, 600);
  const raw = await req.json().catch(() => null);
  const parsed = checkoutSchema.safeParse(raw);
  if (!parsed.success) return Response.json({ error: "INVALID_INPUT", fields: fieldErrors(parsed.error) }, { status: 422 });

  const cartId = await currentCartId(false);
  if (!cartId) throw Errors.invalid("CART_EMPTY");
  const cart = await prisma.cart.findUnique({ where: { id: cartId }, include: { items: true } });
  if (!cart?.items.length) throw Errors.invalid("CART_EMPTY");

  let utm: Record<string, string> | undefined;
  try {
    utm = JSON.parse((await cookies()).get("nds_utm")?.value ?? "null") ?? undefined;
  } catch {
    utm = undefined;
  }
  const customer = await getCustomer();
  const order = await createOrder({
    input: { ...(raw as object), promoCode: cart.promoCode ?? undefined, utm } as never,
    lines: cart.items.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
    sessionCustomerId: customer?.id ?? null,
  });
  await clearCart();
  // The notification is already queued with the order; sending happens after the response,
  // so a slow or unavailable Telegram never delays or breaks the checkout.
  after(flushNotifications);
  return { number: order.number, token: order.publicToken, total: order.total };
});
