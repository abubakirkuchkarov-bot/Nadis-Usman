"use server";

import { tk } from "@/lib/admin-i18n";
import { z } from "zod";
import { adminAction, zf } from "@/server/admin-action";
import { prisma } from "@/server/db";

export const saveCountry = adminAction(
  "shipping.edit",
  z.object({
    code: z.string().regex(/^[A-Z]{2}$/), isNew: zf.bool(), nameRu: zf.req(80), nameUz: zf.str(80), nameEn: zf.str(80), phoneCode: zf.str(6),
    isActive: zf.bool(), price: zf.int(0), freeFrom: zf.optInt(), etaMinDays: zf.int(0), etaMaxDays: zf.int(0), requiresPostalCode: zf.bool(), sortOrder: zf.int(),
  }),
  async (i) => {
    const { isNew, code, ...data } = i;
    if (data.etaMaxDays < data.etaMinDays) data.etaMaxDays = data.etaMinDays;
    if (isNew) await prisma.shippingCountry.create({ data: { code, ...data } });
    else await prisma.shippingCountry.update({ where: { code }, data });
    return { ok: true, message: data.isActive ? tk("Сохранено — доставка доступна") : tk("Сохранено — страна выключена") };
  },
  { action: "shipping.country", entity: "ShippingCountry" },
);

export const saveRegion = adminAction(
  "shipping.edit",
  z.object({
    id: z.string().optional(), countryCode: z.string().regex(/^[A-Z]{2}$/), nameRu: zf.req(80), nameUz: zf.str(80), nameEn: zf.str(80),
    price: zf.optInt(), freeFrom: zf.optInt(), etaMinDays: zf.optInt(), etaMaxDays: zf.optInt(), isActive: zf.bool(), sortOrder: zf.int(),
  }),
  async (i) => {
    const { id, ...data } = i;
    if (id) await prisma.shippingRegion.update({ where: { id }, data });
    else await prisma.shippingRegion.create({ data });
  },
  { action: "shipping.region", entity: "ShippingRegion" },
);

export const deleteRegion = adminAction("shipping.edit", z.object({ id: z.string() }), async (i) => {
  await prisma.shippingRegion.delete({ where: { id: i.id } });
  return { ok: true, message: tk("Удалено") };
}, { action: "shipping.region_delete", entity: "ShippingRegion" });
