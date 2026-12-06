import { prisma, type Tx } from "../db";
import { AppError, Errors } from "../errors";
import { canTransition, STOCK_HOLDING, PAID_STATUSES } from "@/lib/order-status";
import { hasPermission, permissionForStatus, ForbiddenError } from "../permissions";
import { changeStock } from "../inventory";
import { applyBonus } from "../loyalty";
import { getSetting } from "../settings";
import { bonusToEarn } from "@/lib/pricing";
import { audit } from "../audit";
import { recordOrderEvent } from "../notifications";
import type { OrderStatus, StaffRole } from "@/generated/prisma/enums";

export type StatusActor = { id: string; role: StaffRole } | { system: true };

export type StatusChangeInput = {
  orderId: string;
  to: OrderStatus;
  note?: string;
  /** Required for PAYMENT_CONFIRMED: what the staff member actually verified. */
  payment?: { method: string; amount: number; reference?: string };
  trackingNumber?: string;
  carrier?: string;
  /** For REFUNDED after shipping: return the goods to stock. */
  restock?: boolean;
  /**
   * Reservation expiry guard (system job). Re-checked under the row lock: the change
   * only happens if the order is STILL awaiting payment and its reservation ended
   * before this moment. Protects orders confirmed or extended after the job selected them.
   */
  onlyIfExpiredAt?: Date;
};

async function releaseStock(tx: Tx, orderId: string, number: string, staffId: string | null, reason: "CANCEL" | "RETURN") {
  const items = await tx.orderItem.findMany({ where: { orderId, variantId: { not: null } }, orderBy: { variantId: "asc" } });
  for (const it of items) {
    await changeStock(tx, { variantId: it.variantId!, delta: it.quantity, reason, orderId, staffId, note: number });
  }
  await tx.order.update({ where: { id: orderId }, data: { stockReleased: true } });
}

export async function changeOrderStatus(actor: StatusActor, input: StatusChangeInput) {
  const staffId = "system" in actor ? null : actor.id;
  if (!("system" in actor)) {
    const perm = permissionForStatus(input.to);
    if (!hasPermission(actor.role, perm)) throw new ForbiddenError(perm);
  }

  const earnPercent = await getSetting("loyalty.earnPercent");
  const loyaltyEnabled = await getSetting("loyalty.enabled");
  const reservationHours = await getSetting("orders.reservationHours");

  const result = await prisma.$transaction(async (tx) => {
    // Lock the order row so two staff members cannot apply conflicting changes.
    const locked = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Order" WHERE "id" = ${input.orderId} FOR UPDATE`;
    if (!locked.length) throw Errors.notFound("ORDER_NOT_FOUND");
    const order = await tx.order.findUniqueOrThrow({ where: { id: input.orderId } });
    const from = order.status;
    if (input.onlyIfExpiredAt) {
      const expired = from === "AWAITING_PAYMENT" && order.reservedUntil !== null && order.reservedUntil < input.onlyIfExpiredAt;
      if (!expired) throw new AppError("RESERVATION_NOT_EXPIRED", 409, { status: from });
    }
    if (from === input.to) throw new AppError("STATUS_UNCHANGED", 409);
    if (!canTransition(from, input.to)) throw new AppError("STATUS_TRANSITION_NOT_ALLOWED", 409, { from, to: input.to });

    const now = new Date();
    const data: Record<string, unknown> = { status: input.to };

    switch (input.to) {
      case "PAYMENT_UNDER_REVIEW":
        await tx.payment.updateMany({ where: { orderId: order.id, status: "PENDING" }, data: { status: "UNDER_REVIEW" } });
        break;
      case "AWAITING_PAYMENT": {
        await tx.payment.updateMany({ where: { orderId: order.id, status: "UNDER_REVIEW" }, data: { status: "PENDING", note: input.note ?? "" } });
        // Back from review (payment not found yet): give the customer a fresh reservation window,
        // otherwise an old deadline would let the expiry job cancel the order minutes later.
        const minUntil = new Date(now.getTime() + reservationHours * 3600_000);
        if (!order.reservedUntil || order.reservedUntil < minUntil) data.reservedUntil = minUntil;
        break;
      }
      case "PAYMENT_CONFIRMED": {
        // Only an authorized person who checked the actual receipt of money may confirm.
        const p = input.payment;
        if (!p || !p.method || !Number.isInteger(p.amount) || p.amount <= 0) throw Errors.invalid("PAYMENT_DETAILS_REQUIRED");
        const open = await tx.payment.findFirst({ where: { orderId: order.id, status: { in: ["PENDING", "UNDER_REVIEW"] } } });
        const paymentData = {
          method: p.method,
          amount: p.amount,
          reference: p.reference || null,
          status: "CONFIRMED" as const,
          confirmedById: staffId,
          confirmedAt: now,
          note: input.note ?? "",
        };
        if (open) await tx.payment.update({ where: { id: open.id }, data: paymentData });
        else await tx.payment.create({ data: { orderId: order.id, provider: "TELEGRAM_MANUAL", ...paymentData } });
        data.paidAt = now;
        data.reservedUntil = null;
        // Bestseller statistics count paid units only.
        const items = await tx.orderItem.findMany({ where: { orderId: order.id, productId: { not: null } } });
        for (const it of items) await tx.product.updateMany({ where: { id: it.productId! }, data: { salesCount: { increment: it.quantity } } });
        break;
      }
      case "SHIPPED":
        data.shippedAt = now;
        data.shippingStatus = "SHIPPED";
        if (input.trackingNumber) data.trackingNumber = input.trackingNumber.slice(0, 100);
        if (input.carrier) data.carrier = input.carrier.slice(0, 100);
        break;
      case "PACKED":
        data.shippingStatus = "PACKED";
        break;
      case "DELIVERED": {
        data.deliveredAt = now;
        data.shippingStatus = "DELIVERED";
        if (loyaltyEnabled && order.customerId && order.placedByAccount && order.loyaltyEarned === 0) {
          const earn = bonusToEarn(order.total - order.shippingCost, earnPercent);
          if (earn > 0) {
            await applyBonus(tx, { customerId: order.customerId, amount: earn, type: "EARN", orderId: order.id, note: order.number });
            data.loyaltyEarned = earn;
          }
        }
        break;
      }
      case "CANCELLED":
      case "REFUNDED": {
        data.cancelledAt = now;
        if (input.to === "REFUNDED") data.shippingStatus = order.shippingStatus === "DELIVERED" ? "RETURNED" : order.shippingStatus;
        else data.shippingStatus = "CANCELLED";
        const holdsStock = STOCK_HOLDING.includes(from) && !order.stockReleased;
        if (holdsStock) await releaseStock(tx, order.id, order.number, staffId, "CANCEL");
        else if (input.to === "REFUNDED" && input.restock && !order.stockReleased) await releaseStock(tx, order.id, order.number, staffId, "RETURN");
        if (PAID_STATUSES.includes(from)) {
          await tx.payment.updateMany({ where: { orderId: order.id, status: "CONFIRMED" }, data: { status: "REFUNDED" } });
          const items = await tx.orderItem.findMany({ where: { orderId: order.id, productId: { not: null } } });
          for (const it of items) await tx.$executeRaw`UPDATE "Product" SET "salesCount" = GREATEST(0, "salesCount" - ${it.quantity}) WHERE "id" = ${it.productId}`;
        } else {
          await tx.payment.updateMany({ where: { orderId: order.id, status: { in: ["PENDING", "UNDER_REVIEW"] } }, data: { status: "REJECTED" } });
        }
        if (order.customerId) {
          if (order.bonusUsed > 0) await applyBonus(tx, { customerId: order.customerId, amount: order.bonusUsed, type: "REVERSE", orderId: order.id, note: `${order.number}: bonus returned` });
          if (order.loyaltyEarned > 0) {
            await applyBonus(tx, { customerId: order.customerId, amount: -order.loyaltyEarned, type: "REVERSE", orderId: order.id, note: `${order.number}: earned bonus reversed`, clampDebit: true });
            data.loyaltyEarned = 0;
          }
        }
        if (order.promoCodeId && input.to === "CANCELLED") {
          await tx.$executeRaw`UPDATE "PromoCode" SET "usedCount" = GREATEST(0, "usedCount" - 1) WHERE "id" = ${order.promoCodeId}`;
        }
        break;
      }
    }

    const updated = await tx.order.update({ where: { id: order.id }, data });
    await tx.orderStatusHistory.create({ data: { orderId: order.id, fromStatus: from, toStatus: input.to, staffId, note: input.note ?? "" } });
    await audit({ staffId, action: "order.status", entity: "Order", entityId: order.id, data: { from, to: input.to, note: input.note, payment: input.payment } }, tx);
    await recordOrderEvent(tx, { type: "order.status", orderId: order.id, fromStatus: from, toStatus: input.to, actorId: staffId, note: input.note ?? "" });
    return { order: updated, from };
  }, { timeout: 20_000 });

  return result;
}

/** Cancels unpaid orders whose reservation expired and returns their stock. */
export async function expireReservations(now = new Date()) {
  const expired = await prisma.order.findMany({
    where: { status: "AWAITING_PAYMENT", reservedUntil: { lt: now } },
    select: { id: true },
    take: 200,
  });
  let count = 0;
  for (const o of expired) if (await expireOrder(o.id, now)) count++;
  return count;
}

/**
 * Cancels one order whose reservation expired. Status and deadline are re-checked under
 * the row lock, so an order that staff confirmed (or moved to review) after the job read
 * the list is left untouched. Returns false when the order no longer qualifies.
 */
export async function expireOrder(orderId: string, now = new Date()): Promise<boolean> {
  try {
    await changeOrderStatus({ system: true }, { orderId, to: "CANCELLED", note: "Reservation expired: payment not received in time", onlyIfExpiredAt: now });
    return true;
  } catch (e) {
    if (e instanceof AppError && ["RESERVATION_NOT_EXPIRED", "ORDER_NOT_FOUND"].includes(e.code)) return false;
    console.error("[expire-reservations]", orderId, e);
    return false;
  }
}
