import { prisma, type Tx } from "./db";
import { computePromoDiscount, type PriceLine, type PromoRule } from "@/lib/pricing";
import type { PromoCode, Category } from "@/generated/prisma/client";

export type PromoWithCategories = PromoCode & { categories: Pick<Category, "id">[] };

export function toRule(p: PromoWithCategories): PromoRule {
  return { type: p.type, value: p.value, minSubtotal: p.minSubtotal, minQuantity: p.minQuantity, categoryIds: p.categories.map((c) => c.id) };
}

export type PromoResult = { ok: true; promo: PromoWithCategories; discount: number } | { ok: false; code: string };

/**
 * Validates a promo code against the current cart and customer.
 * customer: an id of a signed-in customer or the normalized phone of a guest.
 */
export async function evaluatePromo(
  codeRaw: string,
  lines: PriceLine[],
  customer: { customerId?: string | null; phone?: string | null },
  db: Tx | typeof prisma = prisma,
  now = new Date(),
): Promise<PromoResult> {
  const code = codeRaw.trim().toUpperCase();
  if (!code) return { ok: false, code: "PROMO_NOT_FOUND" };
  const promo = await db.promoCode.findUnique({ where: { code }, include: { categories: { select: { id: true } } } });
  if (!promo || !promo.isActive) return { ok: false, code: "PROMO_NOT_FOUND" };
  if (promo.startsAt && promo.startsAt > now) return { ok: false, code: "PROMO_NOT_STARTED" };
  if (promo.endsAt && promo.endsAt < now) return { ok: false, code: "PROMO_EXPIRED" };
  if (promo.usageLimit != null && promo.usedCount >= promo.usageLimit) return { ok: false, code: "PROMO_LIMIT_REACHED" };

  const customerFilter = customer.customerId
    ? { customerId: customer.customerId }
    : customer.phone
      ? { phone: customer.phone }
      : null;

  if (promo.firstOrderOnly) {
    if (!customerFilter) return { ok: false, code: "PROMO_FIRST_ORDER_ONLY" };
    const previous = await db.order.count({ where: { ...customerFilter, status: { notIn: ["CANCELLED"] } } });
    if (previous > 0) return { ok: false, code: "PROMO_FIRST_ORDER_ONLY" };
  }
  if (promo.perCustomerLimit != null && customerFilter) {
    const used = await db.promoRedemption.count({
      where: { promoId: promo.id, order: { ...customerFilter, status: { notIn: ["CANCELLED"] } } },
    });
    if (used >= promo.perCustomerLimit) return { ok: false, code: "PROMO_LIMIT_REACHED" };
  }
  const r = computePromoDiscount(toRule(promo), lines);
  if (!r.ok) return { ok: false, code: r.code };
  return { ok: true, promo, discount: r.discount };
}

/** Atomically consumes one use. Returns false when the limit was reached concurrently. */
export async function consumePromo(tx: Tx, promoId: string): Promise<boolean> {
  const n = await tx.$executeRaw`
    UPDATE "PromoCode" SET "usedCount" = "usedCount" + 1
    WHERE "id" = ${promoId} AND ("usageLimit" IS NULL OR "usedCount" < "usageLimit")`;
  return n === 1;
}
