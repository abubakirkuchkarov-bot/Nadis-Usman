import { after } from "next/server";
import { route } from "@/server/api";
import { requireStaff } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { Errors } from "@/server/errors";
import { maxUploadBytes, processStoredImage, storeOriginal } from "@/server/media/service";
import { listProductImages } from "@/server/media/admin-images";
import { audit } from "@/server/audit";

export const maxDuration = 60;

export const GET = route<RouteContext<"/api/admin/products/[id]/images">>(async (_req, ctx) => {
  await requireStaff("products.view");
  const { id } = await ctx.params;
  return { images: await listProductImages(id) };
});

/** Direct multipart upload (local storage / small files). One file per request so the UI can show per-file progress. */
export const POST = route<RouteContext<"/api/admin/products/[id]/images">>(async (req, ctx) => {
  const staff = await requireStaff("products.edit");
  const { id } = await ctx.params;
  const product = await prisma.product.findUnique({ where: { id }, select: { id: true } });
  if (!product) throw Errors.notFound();
  const len = Number(req.headers.get("content-length") || 0);
  if (len > (await maxUploadBytes()) + 64 * 1024) throw new (await import("@/server/media/process")).ImageError("FILE_TOO_LARGE");
  const fd = await req.formData();
  const file = fd.get("file");
  if (!(file instanceof File)) throw Errors.invalid("NO_FILE");
  const colorId = (fd.get("colorId") as string) || null;
  const buffer = Buffer.from(await file.arrayBuffer());
  const img = await storeOriginal({ productId: id, buffer, originalName: file.name, colorId });
  await audit({ staffId: staff.id, action: "image.upload", entity: "ProductImage", entityId: img.id, data: { productId: id, name: file.name, size: buffer.length } });
  after(() => processStoredImage(img.id, buffer));
  return { id: img.id, status: img.status };
});
