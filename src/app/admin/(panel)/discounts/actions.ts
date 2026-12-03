"use server";

import { tk } from "@/lib/admin-i18n";
import { z } from "zod";
import { adminAction, zf } from "@/server/admin-action";
import { prisma } from "@/server/db";
import { AppError } from "@/server/errors";

/**
 * Bulk sale: sets a discounted price for the selected products and keeps the
 * original as compare-at price, so the storefront shows a real old/new price.
 * "Remove" restores the compare-at price.
 */
export const applyDiscount = adminAction(
  "discounts.edit",
  z.object({ mode: z.enum(["apply", "remove"]), percent: zf.optInt(), categoryId: zf.str(40), productIds: zf.ids() }),
  async (i, _staff, t) => {
    const where = i.productIds.length ? { id: { in: i.productIds } } : i.categoryId ? { categoryId: i.categoryId } : null;
    if (!where) throw new AppError(tk("Выберите товары или категорию"), 422);
    const products = await prisma.product.findMany({ where });
    let n = 0;
    await prisma.$transaction(async (tx) => {
      for (const p of products) {
        if (i.mode === "remove") {
          if (!p.compareAtPrice) continue;
          await tx.product.update({ where: { id: p.id }, data: { price: p.compareAtPrice, compareAtPrice: null } });
          n++;
        } else {
          const pct = i.percent ?? 0;
          if (pct < 1 || pct > 90) throw new AppError(tk("Скидка должна быть от 1 до 90%"), 422);
          const base = p.compareAtPrice ?? p.price; // re-applying never compounds the discount
          const price = Math.max(1, Math.round((base * (100 - pct)) / 100 / 1000) * 1000);
          await tx.product.update({ where: { id: p.id }, data: { price, compareAtPrice: base } });
          n++;
        }
      }
    });
    return { ok: true, message: i.mode === "apply" ? t("Скидка применена к {n} товарам (цены округлены до 1 000)", { n }) : t("Скидка снята с {n} товаров", { n }) };
  },
  { action: "discount.bulk", entity: "Product" },
);
