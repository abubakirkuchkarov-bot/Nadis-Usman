"use server";

import { tk } from "@/lib/admin-i18n";
import { after } from "next/server";
import { z } from "zod";
import { adminAction, zf } from "@/server/admin-action";
import { changeOrderStatus } from "@/server/orders/status";
import { notifyStatusChange } from "@/server/notifications";
import { prisma } from "@/server/db";
import { ORDER_STATUSES } from "@/lib/order-status";

export const changeStatus = adminAction(
  "orders.view", // the exact permission for the target status is enforced inside changeOrderStatus
  z.object({
    id: z.string(),
    to: z.enum(ORDER_STATUSES),
    note: zf.str(500),
    method: zf.str(40),
    amount: zf.optInt(),
    reference: zf.str(100),
    trackingNumber: zf.str(100),
    carrier: zf.str(100),
    restock: zf.bool(),
  }),
  async (i, staff) => {
    await changeOrderStatus(staff, {
      orderId: i.id,
      to: i.to,
      note: i.note,
      payment: i.to === "PAYMENT_CONFIRMED" ? { method: i.method, amount: i.amount ?? 0, reference: i.reference } : undefined,
      trackingNumber: i.trackingNumber || undefined,
      carrier: i.carrier || undefined,
      restock: i.restock,
    });
    after(() => notifyStatusChange(i.id, i.to));
    return { ok: true, message: tk("Статус обновлён") };
  },
);

export const updateShipping = adminAction(
  "orders.fulfill",
  z.object({ id: z.string(), trackingNumber: zf.str(100), carrier: zf.str(100) }),
  async (i) => {
    await prisma.order.update({ where: { id: i.id }, data: { trackingNumber: i.trackingNumber || null, carrier: i.carrier || null } });
  },
  { action: "order.shipping", entity: "Order" },
);

export const addOrderNote = adminAction(
  "orders.edit",
  z.object({ id: z.string(), note: zf.req(1000) }),
  async (i, staff) => {
    const o = await prisma.order.findUniqueOrThrow({ where: { id: i.id } });
    if (o.customerId) await prisma.customerInteraction.create({ data: { customerId: o.customerId, staffId: staff.id, type: "NOTE", content: `[${o.number}] ${i.note}` } });
    return { ok: true, message: tk("Заметка добавлена") };
  },
  { action: "order.note", entity: "Order" },
);
