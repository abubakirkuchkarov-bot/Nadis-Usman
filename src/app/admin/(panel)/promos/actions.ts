"use server";

import { tk } from "@/lib/admin-i18n";
import { z } from "zod";
import { adminAction, zf } from "@/server/admin-action";
import { prisma } from "@/server/db";
import { AppError } from "@/server/errors";

const schema = z.object({
  id: z.string().optional(),
  code: zf.req(30).transform((s) => s.toUpperCase().replace(/\s+/g, "")).refine((s) => /^[A-Z0-9_-]{3,30}$/.test(s), tk("Латиница, цифры, - _")),
  description: zf.str(300),
  type: z.enum(["PERCENT", "FIXED"]),
  value: zf.int(1),
  minSubtotal: zf.int(0),
  minQuantity: zf.int(0),
  firstOrderOnly: zf.bool(),
  usageLimit: zf.optInt(),
  perCustomerLimit: zf.optInt(),
  startsAt: zf.date(),
  endsAt: zf.date(),
  isActive: zf.bool(),
  isPublic: zf.bool(),
  categoryIds: zf.ids(),
});

export const savePromo = adminAction("promos.edit", schema, async (i, _staff, t) => {
  if (i.type === "PERCENT" && i.value > 90) throw new AppError(tk("Процент не больше 90"), 422);
  if (i.startsAt && i.endsAt && i.endsAt <= i.startsAt) throw new AppError(tk("Дата окончания раньше начала"), 422);
  const { id, categoryIds, ...rest } = i;
  const data = { ...rest, usageLimit: rest.usageLimit || null, perCustomerLimit: rest.perCustomerLimit || null };
  if (id) {
    const cur = await prisma.promoCode.findUniqueOrThrow({ where: { id } });
    if (data.usageLimit != null && data.usageLimit < cur.usedCount) throw new AppError(t("Лимит меньше уже использованных ({n})", { n: cur.usedCount }), 422);
    await prisma.promoCode.update({ where: { id }, data: { ...data, categories: { set: categoryIds.map((c) => ({ id: c })) } } });
  } else {
    await prisma.promoCode.create({ data: { ...data, categories: { connect: categoryIds.map((c) => ({ id: c })) } } });
  }
  return { ok: true, message: id ? tk("Сохранено") : tk("Промокод создан") };
}, { action: "promo.save", entity: "PromoCode" });

/** Used codes are deactivated instead of deleted (orders reference them). */
export const deletePromo = adminAction("promos.edit", z.object({ id: z.string() }), async (i) => {
  const used = await prisma.order.count({ where: { promoCodeId: i.id } });
  if (used) {
    await prisma.promoCode.update({ where: { id: i.id }, data: { isActive: false } });
    return { ok: true, message: tk("Код уже использовался — он выключен, а не удалён") };
  }
  await prisma.promoCode.delete({ where: { id: i.id } });
  return { ok: true, message: tk("Удалено") };
}, { action: "promo.delete", entity: "PromoCode" });
