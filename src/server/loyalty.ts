import type { Tx } from "./db";
import type { LoyaltyType } from "@/generated/prisma/enums";

/**
 * Applies a signed bonus change. Debits are conditional so the balance can
 * never go negative even under concurrency. Returns the amount actually applied.
 */
export async function applyBonus(
  tx: Tx,
  args: { customerId: string; amount: number; type: LoyaltyType; orderId?: string | null; note?: string; staffId?: string | null; clampDebit?: boolean },
): Promise<number> {
  if (args.amount === 0) return 0;
  let amount = args.amount;
  if (amount < 0) {
    if (args.clampDebit) {
      const c = await tx.customer.findUniqueOrThrow({ where: { id: args.customerId }, select: { bonusBalance: true } });
      amount = -Math.min(-amount, c.bonusBalance);
      if (amount === 0) return 0;
    }
    const n = await tx.customer.updateMany({
      where: { id: args.customerId, bonusBalance: { gte: -amount } },
      data: { bonusBalance: { decrement: -amount } },
    });
    if (n.count !== 1) throw new Error("INSUFFICIENT_BONUS");
  } else {
    await tx.customer.update({ where: { id: args.customerId }, data: { bonusBalance: { increment: amount } } });
  }
  const c = await tx.customer.findUniqueOrThrow({ where: { id: args.customerId }, select: { bonusBalance: true } });
  await tx.loyaltyTransaction.create({
    data: {
      customerId: args.customerId,
      orderId: args.orderId ?? null,
      type: args.type,
      amount,
      balanceAfter: c.bonusBalance,
      note: args.note ?? "",
      staffId: args.staffId ?? null,
    },
  });
  return amount;
}
