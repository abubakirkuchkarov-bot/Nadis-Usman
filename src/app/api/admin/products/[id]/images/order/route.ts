import { z } from "zod";
import { route, parseJson } from "@/server/api";
import { requireStaff } from "@/server/auth/staff";
import { prisma } from "@/server/db";

export const POST = route<RouteContext<"/api/admin/products/[id]/images/order">>(async (req, ctx) => {
  await requireStaff("products.edit");
  const { id } = await ctx.params;
  const { ids } = await parseJson(req, z.object({ ids: z.array(z.string().max(40)).max(100) }));
  await prisma.$transaction(ids.map((imageId, n) => prisma.productImage.updateMany({ where: { id: imageId, productId: id }, data: { sortOrder: n } })));
  return { ok: true };
});
