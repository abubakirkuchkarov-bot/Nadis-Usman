import { z } from "zod";
import { after } from "next/server";
import { route, parseJson } from "@/server/api";
import { requireStaff } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { Errors } from "@/server/errors";
import { deleteImage, processStoredImage } from "@/server/media/service";
import { audit } from "@/server/audit";

const patch = z.object({
  isPrimary: z.literal(true).optional(),
  colorId: z.string().max(40).nullable().optional(),
  altRu: z.string().max(200).optional(),
  altUz: z.string().max(200).optional(),
  altEn: z.string().max(200).optional(),
  retry: z.literal(true).optional(),
});

export const PATCH = route<RouteContext<"/api/admin/images/[imageId]">>(async (req, ctx) => {
  const staff = await requireStaff("products.edit");
  const { imageId } = await ctx.params;
  const b = await parseJson(req, patch);
  const img = await prisma.productImage.findUnique({ where: { id: imageId } });
  if (!img) throw Errors.notFound();
  if (b.retry) {
    await prisma.productImage.update({ where: { id: imageId }, data: { status: "PROCESSING", error: null } });
    after(() => processStoredImage(imageId));
    return { ok: true };
  }
  await prisma.$transaction(async (tx) => {
    if (b.isPrimary) await tx.productImage.updateMany({ where: { productId: img.productId }, data: { isPrimary: false } });
    await tx.productImage.update({
      where: { id: imageId },
      data: {
        ...(b.isPrimary ? { isPrimary: true } : {}),
        ...(b.colorId !== undefined ? { colorId: b.colorId || null } : {}),
        ...(b.altRu !== undefined ? { altRu: b.altRu } : {}),
        ...(b.altUz !== undefined ? { altUz: b.altUz } : {}),
        ...(b.altEn !== undefined ? { altEn: b.altEn } : {}),
      },
    });
  });
  await audit({ staffId: staff.id, action: "image.update", entity: "ProductImage", entityId: imageId, data: b });
  return { ok: true };
});

export const DELETE = route<RouteContext<"/api/admin/images/[imageId]">>(async (_req, ctx) => {
  const staff = await requireStaff("products.edit");
  const { imageId } = await ctx.params;
  await deleteImage(imageId);
  await audit({ staffId: staff.id, action: "image.delete", entity: "ProductImage", entityId: imageId });
  return { ok: true };
});
