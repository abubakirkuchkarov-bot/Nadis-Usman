import { z } from "zod";
import { route, parseJson } from "@/server/api";
import { prisma } from "@/server/db";
import { enforceRateLimit } from "@/server/rate-limit";
import { clientIp } from "@/server/auth/staff";
import { getCustomer } from "@/server/auth/customer";
import { Errors } from "@/server/errors";

export const POST = route(async (req) => {
  await enforceRateLimit(`stock-alert:${await clientIp()}`, 10, 3600);
  const b = await parseJson(req, z.object({ variantId: z.string().max(40), contact: z.string().trim().min(3).max(120), locale: z.enum(["ru", "uz", "en"]) }));
  const v = await prisma.productVariant.findUnique({ where: { id: b.variantId }, select: { id: true } });
  if (!v) throw Errors.notFound();
  const c = await getCustomer();
  await prisma.stockNotification.upsert({
    where: { variantId_contact: { variantId: b.variantId, contact: b.contact } },
    create: { variantId: b.variantId, contact: b.contact, locale: b.locale, customerId: c?.id ?? null },
    update: { notifiedAt: null },
  });
  return { ok: true };
});
