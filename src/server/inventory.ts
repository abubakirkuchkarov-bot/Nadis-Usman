import { prisma, type Tx } from "./db";
import { Errors } from "./errors";
import type { InventoryReason } from "@/generated/prisma/enums";

/**
 * Changes stock of one variant. Decreases are conditional (stock >= qty) and the
 * DB has CHECK (stock >= 0), so stock can never become negative.
 */
export async function changeStock(
  tx: Tx,
  args: { variantId: string; delta: number; reason: InventoryReason; orderId?: string; staffId?: string | null; note?: string },
): Promise<number> {
  const { variantId, delta } = args;
  if (!Number.isInteger(delta) || delta === 0) throw Errors.invalid("INVALID_QUANTITY");
  let rows: { stock: number }[];
  if (delta < 0) {
    rows = await tx.$queryRaw<{ stock: number }[]>`
      UPDATE "ProductVariant" SET "stock" = "stock" + ${delta}, "updatedAt" = now()
      WHERE "id" = ${variantId} AND "stock" >= ${-delta}
      RETURNING "stock"`;
    if (!rows.length) {
      const v = await tx.productVariant.findUnique({ where: { id: variantId }, select: { sku: true, stock: true } });
      throw Errors.outOfStock({ variantId, sku: v?.sku, available: v?.stock ?? 0 });
    }
  } else {
    rows = await tx.$queryRaw<{ stock: number }[]>`
      UPDATE "ProductVariant" SET "stock" = "stock" + ${delta}, "updatedAt" = now()
      WHERE "id" = ${variantId} RETURNING "stock"`;
    if (!rows.length) throw Errors.notFound("VARIANT_NOT_FOUND");
  }
  const stockAfter = Number(rows[0].stock);
  await tx.inventoryMovement.create({
    data: { variantId, delta, stockAfter, reason: args.reason, orderId: args.orderId ?? null, staffId: args.staffId ?? null, note: args.note ?? "" },
  });
  return stockAfter;
}

/** Sets an absolute stock value (inventory count) and records the difference. */
export async function setStock(variantId: string, newStock: number, staffId: string | null, note = "", reason: InventoryReason = "ADJUSTMENT") {
  if (!Number.isInteger(newStock) || newStock < 0) throw Errors.invalid("INVALID_QUANTITY");
  return prisma.$transaction(async (tx) => {
    const v = await tx.$queryRaw<{ stock: number }[]>`SELECT "stock" FROM "ProductVariant" WHERE "id" = ${variantId} FOR UPDATE`;
    if (!v.length) throw Errors.notFound("VARIANT_NOT_FOUND");
    const delta = newStock - Number(v[0].stock);
    if (delta === 0) return newStock;
    return changeStock(tx, { variantId, delta, reason, staffId, note });
  });
}

export async function lowStockVariants(threshold = 2, take = 20) {
  return prisma.productVariant.findMany({
    where: { isActive: true, stock: { lte: threshold }, product: { status: "ACTIVE" } },
    include: { product: { select: { nameRu: true, sku: true, id: true } }, color: true, size: true },
    orderBy: { stock: "asc" },
    take,
  });
}
