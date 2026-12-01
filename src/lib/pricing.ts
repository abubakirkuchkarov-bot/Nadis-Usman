/** Pure pricing rules shared by cart preview and order creation (server is the source of truth). */

export type PriceLine = { categoryId: string; unitPrice: number; quantity: number };

export type PromoRule = {
  type: "PERCENT" | "FIXED";
  value: number;
  minSubtotal: number;
  minQuantity: number;
  categoryIds: string[]; // empty => whole cart
};

export function subtotalOf(lines: PriceLine[]): number {
  return lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
}

export type PromoCheck = { ok: true; discount: number } | { ok: false; code: string };

export function computePromoDiscount(rule: PromoRule, lines: PriceLine[]): PromoCheck {
  const subtotal = subtotalOf(lines);
  if (subtotal < rule.minSubtotal) return { ok: false, code: "PROMO_MIN_SUBTOTAL" };
  const eligible = rule.categoryIds.length ? lines.filter((l) => rule.categoryIds.includes(l.categoryId)) : lines;
  if (!eligible.length) return { ok: false, code: "PROMO_NOT_APPLICABLE" };
  const eligibleQty = eligible.reduce((s, l) => s + l.quantity, 0);
  if (rule.minQuantity > 0 && eligibleQty < rule.minQuantity) return { ok: false, code: "PROMO_MIN_QUANTITY" };
  const base = subtotalOf(eligible);
  const raw = rule.type === "PERCENT" ? Math.floor((base * Math.min(100, Math.max(0, rule.value))) / 100) : rule.value;
  return { ok: true, discount: Math.max(0, Math.min(raw, base)) };
}

export type ShippingRule = { price: number; freeFrom: number | null };

export function computeShipping(rule: ShippingRule, amountAfterDiscount: number): number {
  if (rule.freeFrom != null && amountAfterDiscount >= rule.freeFrom) return 0;
  return Math.max(0, rule.price);
}

/** Bonus points (1 point = 1 UZS) that can be spent on this order. */
export function maxRedeemableBonus(balance: number, goodsTotal: number, maxRedeemPercent: number): number {
  return Math.max(0, Math.min(balance, Math.floor((goodsTotal * maxRedeemPercent) / 100)));
}

export function bonusToEarn(goodsPaid: number, earnPercent: number): number {
  return Math.max(0, Math.floor((goodsPaid * earnPercent) / 100));
}

export type Totals = { subtotal: number; discount: number; bonusUsed: number; shipping: number; total: number };

export function computeTotals(args: {
  lines: PriceLine[];
  promo?: PromoRule | null;
  shipping: ShippingRule | null;
  bonusRequested?: number;
  bonusBalance?: number;
  maxRedeemPercent?: number;
}): Totals & { promoError?: string } {
  const subtotal = subtotalOf(args.lines);
  let discount = 0;
  let promoError: string | undefined;
  if (args.promo) {
    const r = computePromoDiscount(args.promo, args.lines);
    if (r.ok) discount = r.discount;
    else promoError = r.code;
  }
  const goods = subtotal - discount;
  const maxBonus = maxRedeemableBonus(args.bonusBalance ?? 0, goods, args.maxRedeemPercent ?? 0);
  const bonusUsed = Math.max(0, Math.min(args.bonusRequested ?? 0, maxBonus));
  const shipping = args.shipping ? computeShipping(args.shipping, goods) : 0;
  return { subtotal, discount, bonusUsed, shipping, total: goods - bonusUsed + shipping, promoError };
}
