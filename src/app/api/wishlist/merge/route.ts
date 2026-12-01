import { z } from "zod";
import { route, parseJson } from "@/server/api";
import { getCustomer } from "@/server/auth/customer";
import { prisma } from "@/server/db";
import { Errors } from "@/server/errors";

/** Transfers a guest's browser wishlist into the account after sign-in / registration. */
export const POST = route(async (req) => {
  const c = await getCustomer();
  if (!c) throw Errors.unauthorized();
  const { ids } = await parseJson(req, z.object({ ids: z.array(z.string().max(40)).max(200) }));
  const existing = await prisma.product.findMany({ where: { id: { in: ids } }, select: { id: true } });
  await prisma.wishlistItem.createMany({ data: existing.map((p) => ({ customerId: c.id, productId: p.id })), skipDuplicates: true });
  const rows = await prisma.wishlistItem.findMany({ where: { customerId: c.id }, select: { productId: true } });
  return { ids: rows.map((r) => r.productId) };
});
