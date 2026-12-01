import { z } from "zod";
import { route, parseJson } from "@/server/api";
import { getCustomer } from "@/server/auth/customer";
import { prisma } from "@/server/db";
import { Errors } from "@/server/errors";

/** Server wishlist for signed-in customers. Guests keep theirs in localStorage. */
export const GET = route(async () => {
  const c = await getCustomer();
  if (!c) return { signedIn: false, ids: [] };
  const rows = await prisma.wishlistItem.findMany({ where: { customerId: c.id }, orderBy: { createdAt: "desc" }, select: { productId: true } });
  return { signedIn: true, ids: rows.map((r) => r.productId) };
});

const body = z.object({ productId: z.string().min(1).max(40) });

export const POST = route(async (req) => {
  const c = await getCustomer();
  if (!c) throw Errors.unauthorized();
  const { productId } = await parseJson(req, body);
  const exists = await prisma.product.findUnique({ where: { id: productId }, select: { id: true } });
  if (!exists) throw Errors.notFound();
  await prisma.wishlistItem.upsert({ where: { customerId_productId: { customerId: c.id, productId } }, create: { customerId: c.id, productId }, update: {} });
  return { ok: true };
});

export const DELETE = route(async (req) => {
  const c = await getCustomer();
  if (!c) throw Errors.unauthorized();
  const productId = new URL(req.url).searchParams.get("productId") ?? "";
  await prisma.wishlistItem.deleteMany({ where: { customerId: c.id, productId } });
  return { ok: true };
});
