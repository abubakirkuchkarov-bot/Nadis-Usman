import { after } from "next/server";
import { z } from "zod";
import { route, parseJson } from "@/server/api";
import { requireStaff } from "@/server/auth/staff";
import { processStoredImage, registerDirectUpload } from "@/server/media/service";
import { audit } from "@/server/audit";

export const maxDuration = 60;

export const POST = route<RouteContext<"/api/admin/products/[id]/images/complete">>(async (req, ctx) => {
  const staff = await requireStaff("products.edit");
  const { id } = await ctx.params;
  const b = await parseJson(req, z.object({ key: z.string().max(300), name: z.string().max(200), colorId: z.string().max(40).nullable().optional() }));
  const img = await registerDirectUpload({ productId: id, key: b.key, originalName: b.name, colorId: b.colorId });
  await audit({ staffId: staff.id, action: "image.upload", entity: "ProductImage", entityId: img.id, data: { productId: id, name: b.name, size: img.sizeBytes } });
  after(() => processStoredImage(img.id));
  return { id: img.id, status: img.status };
});
