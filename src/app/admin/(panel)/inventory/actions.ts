"use server";

import { tk } from "@/lib/admin-i18n";
import { z } from "zod";
import { adminAction, zf } from "@/server/admin-action";
import { prisma } from "@/server/db";
import { changeStock, setStock } from "@/server/inventory";
import { notifyBackInStock } from "@/server/marketing";

/** mode=set: absolute count (stock-take); mode=add: receive goods; mode=sub: write-off. */
export const adjustStock = adminAction(
  "inventory.edit",
  z.object({ variantId: z.string(), mode: z.enum(["set", "add", "sub"]), qty: zf.int(0), note: zf.str(300), reason: z.enum(["RESTOCK", "ADJUSTMENT", "RETURN"]).default("ADJUSTMENT") }),
  async (i, staff, t) => {
    const before = await prisma.productVariant.findUniqueOrThrow({ where: { id: i.variantId }, select: { stock: true } });
    let after: number;
    if (i.mode === "set") after = await setStock(i.variantId, i.qty, staff.id, i.note, i.qty > before.stock ? "RESTOCK" : "ADJUSTMENT");
    else {
      if (i.qty === 0) return { ok: false, error: tk("Укажите количество больше 0") };
      after = await prisma.$transaction((tx) =>
        changeStock(tx, { variantId: i.variantId, delta: i.mode === "add" ? i.qty : -i.qty, reason: i.mode === "add" ? (i.reason === "RETURN" ? "RETURN" : "RESTOCK") : "ADJUSTMENT", staffId: staff.id, note: i.note }),
      );
    }
    let extra = "";
    if (before.stock === 0 && after > 0) {
      const r = await notifyBackInStock(i.variantId);
      if (r.sent || r.pending) extra = t(" · подписчики: отправлено {sent}, ждут ручной связи {pending}", { sent: r.sent, pending: r.pending });
    }
    return { ok: true, message: `${t("Остаток: {before} → {after}", { before: before.stock, after })}${extra}` };
  },
  { action: "inventory.adjust", entity: "ProductVariant" },
);
