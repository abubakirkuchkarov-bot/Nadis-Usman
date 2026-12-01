import "server-only";
import { cookies } from "next/headers";
import { prisma } from "./db";
import { hashToken, newToken } from "./auth/tokens";
import { getCustomer } from "./auth/customer";
import { tr, type Locale } from "@/lib/i18n/config";
import { primaryImageUrl } from "./media/urls";
import { Errors } from "./errors";
import { getSetting } from "./settings";
import { evaluatePromo } from "./promo";

export const CART_COOKIE = "nds_cart";

/** Returns the cart id for this browser, creating the cookie + row when `create` is set. */
export async function currentCartId(create: boolean): Promise<string | null> {
  const jar = await cookies();
  let token = jar.get(CART_COOKIE)?.value;
  if (!token) {
    if (!create) return null;
    token = newToken();
    jar.set(CART_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 86400 });
  }
  const id = hashToken(token);
  if (create) {
    const customer = await getCustomer();
    await prisma.cart.upsert({ where: { id }, create: { id, customerId: customer?.id ?? null }, update: customer ? { customerId: customer.id } : {} });
  }
  return id;
}

export type CartLineView = {
  variantId: string;
  productId: string;
  slug: string;
  name: string;
  sku: string;
  variantSku: string;
  color: string;
  colorHex: string;
  size: string;
  image: string | null;
  unitPrice: number;
  compareAtPrice: number | null;
  quantity: number;
  lineTotal: number;
  stock: number;
  available: boolean;
  categoryId: string;
};

export type CartView = {
  lines: CartLineView[];
  count: number;
  subtotal: number;
  promoCode: string | null;
  discount: number;
  promoError: string | null;
  adjusted: boolean;
};

/**
 * Loads the cart and checks it against live stock: quantities above stock are
 * reduced, unavailable variants are flagged (and excluded from totals).
 */
export async function loadCart(locale: Locale): Promise<CartView> {
  const id = await currentCartId(false);
  const empty: CartView = { lines: [], count: 0, subtotal: 0, promoCode: null, discount: 0, promoError: null, adjusted: false };
  if (!id) return empty;
  const cart = await prisma.cart.findUnique({
    where: { id },
    include: {
      items: {
        orderBy: { createdAt: "asc" },
        include: {
          variant: {
            include: {
              color: true,
              size: true,
              product: { include: { images: { where: { status: "READY" }, orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }] } } },
            },
          },
        },
      },
    },
  });
  if (!cart) return empty;
  let adjusted = false;
  const lines: CartLineView[] = [];
  for (const it of cart.items) {
    const v = it.variant;
    const available = v.isActive && v.product.status === "ACTIVE" && v.stock > 0;
    let qty = it.quantity;
    if (available && qty > v.stock) {
      qty = v.stock;
      adjusted = true;
      await prisma.cartItem.update({ where: { id: it.id }, data: { quantity: qty } });
    }
    const img = v.product.images.find((i) => i.colorId === v.colorId) ?? v.product.images[0];
    const unit = v.priceOverride ?? v.product.price;
    lines.push({
      variantId: v.id,
      productId: v.productId,
      slug: v.product.slug,
      name: tr(v.product, "name", locale),
      sku: v.product.sku,
      variantSku: v.sku,
      color: tr(v.color, "name", locale),
      colorHex: v.color.hex,
      size: tr(v.size, "label", locale) || v.size.code,
      image: img ? primaryImageUrl(img, 320) : null,
      unitPrice: unit,
      compareAtPrice: v.product.compareAtPrice,
      quantity: qty,
      lineTotal: available ? unit * qty : 0,
      stock: v.stock,
      available,
      categoryId: v.product.categoryId,
    });
  }
  const live = lines.filter((l) => l.available);
  const subtotal = live.reduce((s, l) => s + l.lineTotal, 0);
  let discount = 0;
  let promoError: string | null = null;
  if (cart.promoCode && live.length) {
    const customer = await getCustomer();
    const r = await evaluatePromo(cart.promoCode, live.map((l) => ({ categoryId: l.categoryId, unitPrice: l.unitPrice, quantity: l.quantity })), {
      customerId: customer?.id,
      phone: customer?.phone,
    });
    if (r.ok) discount = r.discount;
    else promoError = r.code;
  }
  return { lines, count: live.reduce((s, l) => s + l.quantity, 0), subtotal, promoCode: cart.promoCode, discount, promoError, adjusted };
}

export async function setCartQuantity(variantId: string, quantity: number, mode: "add" | "set") {
  const id = (await currentCartId(true))!;
  const variant = await prisma.productVariant.findUnique({ where: { id: variantId }, include: { product: { select: { status: true } } } });
  if (!variant || !variant.isActive || variant.product.status !== "ACTIVE") throw Errors.invalid("VARIANT_UNAVAILABLE");
  const existing = await prisma.cartItem.findUnique({ where: { cartId_variantId: { cartId: id, variantId } } });
  const max = await getSetting("orders.maxQuantityPerItem");
  const desired = mode === "add" ? (existing?.quantity ?? 0) + quantity : quantity;
  if (desired <= 0) {
    if (existing) await prisma.cartItem.delete({ where: { id: existing.id } });
    return;
  }
  if (variant.stock <= 0) throw Errors.outOfStock({ available: 0 });
  if (desired > variant.stock) throw Errors.outOfStock({ available: variant.stock });
  if (desired > max) throw Errors.invalid("QUANTITY_LIMIT", { max });
  await prisma.cartItem.upsert({
    where: { cartId_variantId: { cartId: id, variantId } },
    create: { cartId: id, variantId, quantity: desired },
    update: { quantity: desired },
  });
  await prisma.cart.update({ where: { id }, data: { abandonedNotifiedAt: null } });
}

export async function removeCartLine(variantId: string) {
  const id = await currentCartId(false);
  if (!id) return;
  await prisma.cartItem.deleteMany({ where: { cartId: id, variantId } });
}

export async function setCartPromo(code: string | null) {
  const id = (await currentCartId(true))!;
  await prisma.cart.update({ where: { id }, data: { promoCode: code ? code.trim().toUpperCase().slice(0, 40) : null } });
}

export async function clearCart() {
  const id = await currentCartId(false);
  if (!id) return;
  await prisma.cartItem.deleteMany({ where: { cartId: id } });
  await prisma.cart.update({ where: { id }, data: { promoCode: null } });
}
