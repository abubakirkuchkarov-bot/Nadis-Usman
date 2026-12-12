import "server-only";
import { randomUUID } from "node:crypto";
import { prisma } from "../db";
import { storage } from "./storage";
import { detectImageType, ImageError, processImage } from "./process";
import { getSetting } from "../settings";

export async function maxUploadBytes(): Promise<number> {
  const mb = Number(process.env.MAX_UPLOAD_MB) || (await getSetting("uploads.maxFileMb"));
  return mb * 1024 * 1024;
}

/** Validates and stores the original, creating a PROCESSING image row. */
export async function storeOriginal(args: { productId: string; buffer: Buffer; originalName: string; colorId?: string | null }) {
  if (args.buffer.length > (await maxUploadBytes())) throw new ImageError("FILE_TOO_LARGE");
  const type = await detectImageType(args.buffer);
  const id = randomUUID();
  const originalKey = `originals/products/${args.productId}/${id}.${type.ext}`;
  await storage().put(originalKey, args.buffer, type.mime);
  const count = await prisma.productImage.count({ where: { productId: args.productId } });
  return prisma.productImage.create({
    data: {
      productId: args.productId,
      colorId: args.colorId || null,
      originalKey,
      originalName: args.originalName.slice(0, 200),
      mimeType: type.mime,
      sizeBytes: args.buffer.length,
      sortOrder: count,
      isPrimary: count === 0,
      status: "PROCESSING",
    },
  });
}

/** Registers an original that the browser uploaded directly to S3 (bypasses the 4.5 MB function body limit). */
export async function registerDirectUpload(args: { productId: string; key: string; originalName: string; colorId?: string | null }) {
  if (!args.key.startsWith(`originals/products/${args.productId}/`) || args.key.includes("..")) throw new ImageError("UNSUPPORTED_TYPE");
  const buffer = await storage().get(args.key);
  if (buffer.length > (await maxUploadBytes())) {
    await storage().delete(args.key);
    throw new ImageError("FILE_TOO_LARGE");
  }
  let type;
  try {
    type = await detectImageType(buffer);
  } catch (e) {
    await storage().delete(args.key);
    throw e;
  }
  const count = await prisma.productImage.count({ where: { productId: args.productId } });
  return prisma.productImage.create({
    data: {
      productId: args.productId,
      colorId: args.colorId || null,
      originalKey: args.key,
      originalName: args.originalName.slice(0, 200),
      mimeType: type.mime,
      sizeBytes: buffer.length,
      sortOrder: count,
      isPrimary: count === 0,
      status: "PROCESSING",
    },
  });
}

/** Generates optimized renditions for an image row. Safe to retry. */
export async function processStoredImage(imageId: string, originalBuffer?: Buffer) {
  const img = await prisma.productImage.findUnique({ where: { id: imageId } });
  if (!img) return;
  try {
    const buf = originalBuffer ?? (await storage().get(img.originalKey));
    const out = await processImage(buf, img.mimeType);
    const renditions: Record<string, string> = {};
    const stamp = Date.now().toString(36);
    for (const r of out.renditions) {
      const key = `public/products/${img.productId}/${img.id}-${stamp}-${r.width}.webp`;
      await storage().put(key, r.buffer, "image/webp");
      renditions[String(r.width)] = key;
    }
    await prisma.productImage.update({
      where: { id: img.id },
      data: { renditions, width: out.width, height: out.height, blurDataUrl: out.blurDataUrl, status: "READY", error: null },
    });
  } catch (e) {
    await prisma.productImage.update({
      where: { id: img.id },
      data: { status: "FAILED", error: e instanceof ImageError ? e.code : "PROCESSING_FAILED" },
    });
  }
}

export async function deleteImage(imageId: string) {
  const img = await prisma.productImage.findUnique({ where: { id: imageId } });
  if (!img) return;
  await prisma.productImage.delete({ where: { id: imageId } });
  const renditions = Object.values((img.renditions as Record<string, string> | null) ?? {});
  // Placed orders show the photo as it was when ordered, so the file they link to must stay.
  const used = renditions.length
    ? await prisma.orderItem.findMany({ where: { OR: renditions.map((k) => ({ imageUrl: { endsWith: `/${k}` } })) }, select: { imageUrl: true }, distinct: ["imageUrl"] })
    : [];
  const unused = renditions.filter((k) => !used.some((o) => o.imageUrl?.endsWith(`/${k}`)));
  await Promise.allSettled([img.originalKey, ...unused].map((k) => storage().delete(k)));
  if (img.isPrimary) {
    const next = await prisma.productImage.findFirst({ where: { productId: img.productId }, orderBy: { sortOrder: "asc" } });
    if (next) await prisma.productImage.update({ where: { id: next.id }, data: { isPrimary: true } });
  }
}
