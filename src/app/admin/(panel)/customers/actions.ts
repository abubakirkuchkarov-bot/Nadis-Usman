"use server";

import { tk } from "@/lib/admin-i18n";
import { z } from "zod";
import { adminAction, zf } from "@/server/admin-action";
import { prisma } from "@/server/db";
import { applyBonus } from "@/server/loyalty";
import { AppError } from "@/server/errors";

export const addInteraction = adminAction(
  "customers.edit",
  z.object({ id: z.string(), type: z.enum(["NOTE", "CALL", "TELEGRAM", "EMAIL"]), content: zf.req(2000) }),
  async (i, staff) => {
    await prisma.customerInteraction.create({ data: { customerId: i.id, type: i.type, content: i.content, staffId: staff.id } });
    return { ok: true, message: tk("Добавлено") };
  },
  { action: "customer.interaction", entity: "Customer" },
);

export const updateCustomer = adminAction(
  "customers.edit",
  z.object({ id: z.string(), notes: zf.str(5000), tags: zf.str(300) }),
  async (i) => {
    const tags = [...new Set(i.tags.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 20);
    await prisma.customer.update({ where: { id: i.id }, data: { notes: i.notes, tags } });
  },
  { action: "customer.update", entity: "Customer" },
);

export const adjustBonus = adminAction(
  "loyalty.edit",
  z.object({ id: z.string(), amount: z.coerce.number().int().refine((n) => n !== 0, tk("Не 0")), note: zf.req(300) }),
  async (i, staff) => {
    try {
      await prisma.$transaction((tx) => applyBonus(tx, { customerId: i.id, amount: i.amount, type: "ADJUST", note: i.note, staffId: staff.id }));
    } catch (e) {
      if (e instanceof Error && e.message === "INSUFFICIENT_BONUS") throw new AppError(tk("Недостаточно бонусов для списания"), 422);
      throw e;
    }
    return { ok: true, message: tk("Баланс изменён") };
  },
  { action: "loyalty.adjust", entity: "Customer" },
);
