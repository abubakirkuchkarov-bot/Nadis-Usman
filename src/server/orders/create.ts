import { prisma, type Tx } from "../db";
import { Errors, AppError } from "../errors";
import { nextOrderNumber } from "./number";
import { changeStock } from "../inventory";
import { consumePromo, evaluatePromo } from "../promo";
import { applyBonus } from "../loyalty";
import { resolveShipping } from "../shipping";
import { getSetting } from "../settings";
import { newToken } from "../auth/tokens";
import { computeShipping, maxRedeemableBonus, type PriceLine } from "@/lib/pricing";
import { checkoutSchema, type CheckoutInput } from "@/lib/validation";
import { primaryImageUrl } from "../media/urls";
import { recordOrderEvent } from "../notifications";

export type OrderLineInput = { variantId: string; quantity: number };

export type CreateOrderResult = { id: string; number: string; publicToken: string; total: number };

/**
 * Creates an order atomically:
 *  - allocates a unique order number (row-locked counter),
 *  - re-prices every line from the database (client prices are never trusted),
 *  - decrements stock with conditional updates (no negative stock, no overselling),
 *  - consumes promo usage and bonus balance,
 *  - snapshots prices, names, variants, customer and address,
 *  - records status history and a pending manual payment.
 * Stock stays reserved until the reservation expires or the order is cancelled.
 */
export async function createOrder(args: {
  input: CheckoutInput;
  lines: OrderLineInput[];
  sessionCustomerId?: string | null;
  now?: Date;
}): Promise<CreateOrderResult> {
  const parsed = checkoutSchema.safeParse(args.input);
  if (!parsed.success) throw Errors.invalid("INVALID_INPUT", { issues: parsed.error.issues.map((i) => i.path.join(".")) });
  const input = parsed.data;
  const now = args.now ?? new Date();

  // Merge duplicate variant lines and validate quantities.
  const merged = new Map<string, number>();
  for (const l of args.lines) {
    if (!Number.isInteger(l.quantity) || l.quantity < 1) throw Errors.invalid("INVALID_QUANTITY");
    merged.set(l.variantId, (merged.get(l.variantId) ?? 0) + l.quantity);
  }
  if (!merged.size) throw Errors.invalid("CART_EMPTY");
  const maxPerItem = await getSetting("orders.maxQuantityPerItem");
  for (const q of merged.values()) if (q > maxPerItem) throw Errors.invalid("QUANTITY_LIMIT", { max: maxPerItem });

  const reservationHours = await getSetting("orders.reservationHours");
  const maxRedeemPercent = await getSetting("loyalty.maxRedeemPercent");
  const loyaltyEnabled = await getSetting("loyalty.enabled");

  return prisma.$transaction(
    async (tx) => {
      // 1. Order number first: serializes concurrent checkouts, which also rules out deadlocks on variant rows.
      const number = await nextOrderNumber(tx, now);

      // 2. Load and price variants from the DB.
      const variantIds = [...merged.keys()].sort();
      const variants = await tx.productVariant.findMany({
        where: { id: { in: variantIds } },
        include: {
          product: { include: { images: { where: { status: "READY" }, orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }] } } },
          color: true,
          size: true,
        },
      });
      if (variants.length !== variantIds.length) throw Errors.invalid("VARIANT_UNAVAILABLE");
      for (const v of variants) {
        if (!v.isActive || v.product.status !== "ACTIVE") throw new AppError("VARIANT_UNAVAILABLE", 409, { sku: v.sku });
      }
      const priceLines: PriceLine[] = variants.map((v) => ({
        categoryId: v.product.categoryId,
        unitPrice: v.priceOverride ?? v.product.price,
        quantity: merged.get(v.id)!,
      }));
      const subtotal = priceLines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);

      // 3. Shipping availability is configured per country/region.
      const shipping = await resolveShipping(input.country, input.region, tx);
      if (!shipping) throw Errors.invalid("SHIPPING_UNAVAILABLE");
      if (shipping.requiresPostalCode && !input.postalCode) throw Errors.invalid("POSTAL_CODE_REQUIRED");

      // 4. Customer: signed-in account, or a CRM record matched by exact phone.
      let customerId: string;
      const placedByAccount = Boolean(args.sessionCustomerId);
      if (args.sessionCustomerId) {
        customerId = args.sessionCustomerId;
      } else {
        const existing = await tx.customer.findUnique({ where: { phone: input.phone } });
        if (existing) {
          customerId = existing.id;
          if (!existing.passwordHash && !existing.email && input.email) {
            const emailTaken = await tx.customer.findUnique({ where: { email: input.email } });
            if (!emailTaken) await tx.customer.update({ where: { id: existing.id }, data: { email: input.email } });
          }
        } else {
          const emailTaken = input.email ? await tx.customer.findUnique({ where: { email: input.email } }) : null;
          const c = await tx.customer.create({
            data: {
              firstName: input.firstName,
              lastName: input.lastName,
              phone: input.phone,
              email: emailTaken ? null : input.email || null,
              locale: input.locale,
              marketingConsent: Boolean(input.marketingConsent),
              consentAt: input.marketingConsent ? now : null,
            },
          });
          customerId = c.id;
        }
      }

      // 5. Promo code.
      let discount = 0;
      let promoId: string | null = null;
      let promoText: string | null = null;
      if (input.promoCode) {
        const r = await evaluatePromo(input.promoCode, priceLines, { customerId: placedByAccount ? customerId : null, phone: input.phone }, tx, now);
        if (!r.ok) throw Errors.invalid(r.code);
        if (!(await consumePromo(tx, r.promo.id))) throw Errors.invalid("PROMO_LIMIT_REACHED");
        discount = r.discount;
        promoId = r.promo.id;
        promoText = r.promo.code;
      }
      const goods = subtotal - discount;

      // 6. Bonus points (only for signed-in customers).
      let bonusUsed = 0;
      if (placedByAccount && loyaltyEnabled && input.bonusToUse && input.bonusToUse > 0) {
        const c = await tx.customer.findUniqueOrThrow({ where: { id: customerId }, select: { bonusBalance: true } });
        bonusUsed = Math.min(input.bonusToUse, maxRedeemableBonus(c.bonusBalance, goods, maxRedeemPercent));
      }
      const shippingCost = computeShipping(shipping, goods);
      const total = goods - bonusUsed + shippingCost;

      // 7. Create order with snapshots.
      const order = await tx.order.create({
        data: {
          number,
          publicToken: newToken(24),
          customerId,
          placedByAccount,
          status: "AWAITING_PAYMENT",
          locale: input.locale,
          subtotal,
          discountTotal: discount,
          bonusUsed,
          shippingCost,
          total,
          promoCodeId: promoId,
          promoCodeText: promoText,
          firstName: input.firstName,
          lastName: input.lastName,
          phone: input.phone,
          email: input.email || null,
          country: input.country,
          region: shipping.regionName,
          city: input.city,
          district: input.district,
          street: input.street,
          house: input.house,
          apartment: input.apartment,
          postalCode: input.postalCode,
          landmark: input.landmark,
          comment: input.comment,
          etaMinDays: shipping.etaMinDays,
          etaMaxDays: shipping.etaMaxDays,
          reservedUntil: new Date(now.getTime() + reservationHours * 3600_000),
          utmSource: input.utm?.source || null,
          utmMedium: input.utm?.medium || null,
          utmCampaign: input.utm?.campaign || null,
          utmContent: input.utm?.content || null,
          utmTerm: input.utm?.term || null,
          createdAt: now,
          items: {
            create: variants.map((v) => {
              const qty = merged.get(v.id)!;
              const unit = v.priceOverride ?? v.product.price;
              const colorImage = v.product.images.find((i) => i.colorId === v.colorId) ?? v.product.images[0];
              return {
                productId: v.productId,
                variantId: v.id,
                productSku: v.product.sku,
                variantSku: v.sku,
                nameRu: v.product.nameRu,
                nameUz: v.product.nameUz,
                nameEn: v.product.nameEn,
                colorName: [v.color.nameRu, v.color.nameUz, v.color.nameEn].join("|"),
                sizeName: v.size.code,
                imageUrl: colorImage ? primaryImageUrl(colorImage, 320) : null,
                unitPrice: unit,
                costPrice: v.product.costPrice,
                quantity: qty,
                lineTotal: unit * qty,
              };
            }),
          },
          history: { create: { toStatus: "AWAITING_PAYMENT", note: "Order placed" } },
          payments: { create: { provider: "TELEGRAM_MANUAL", amount: total, status: "PENDING" } },
        },
      });

      // 8. Reserve stock (sorted ids → consistent lock order).
      for (const id of variantIds) {
        await changeStock(tx, { variantId: id, delta: -merged.get(id)!, reason: "ORDER", orderId: order.id, note: number });
      }

      if (promoId) await tx.promoRedemption.create({ data: { promoId, orderId: order.id, customerId, amount: discount } });
      if (bonusUsed > 0) await applyBonus(tx, { customerId, amount: -bonusUsed, type: "REDEEM", orderId: order.id, note: number });

      await tx.customerInteraction.create({ data: { customerId, type: "SYSTEM", content: `Order ${number} placed (${total} UZS)` } });
      // Same transaction as the order: the staff notification is queued if and only if the order is saved.
      await recordOrderEvent(tx, { type: "order.new", orderId: order.id });

      return { id: order.id, number, publicToken: order.publicToken, total };
    },
    { maxWait: 10_000, timeout: 20_000 },
  );
}

export async function orderLinesFromCart(tx: Tx | typeof prisma, cartId: string): Promise<OrderLineInput[]> {
  const items = await tx.cartItem.findMany({ where: { cartId } });
  return items.map((i) => ({ variantId: i.variantId, quantity: i.quantity }));
}
