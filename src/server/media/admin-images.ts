import "server-only";
import { prisma } from "../db";
import { primaryImageUrl } from "./urls";

export async function listProductImages(productId: string) {
  const imgs = await prisma.productImage.findMany({ where: { productId }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
  return imgs.map((i) => ({
    id: i.id,
    status: i.status,
    error: i.error,
    isPrimary: i.isPrimary,
    colorId: i.colorId,
    originalName: i.originalName,
    sizeBytes: i.sizeBytes,
    width: i.width,
    height: i.height,
    altRu: i.altRu,
    altUz: i.altUz,
    altEn: i.altEn,
    thumb: i.status === "READY" ? primaryImageUrl(i, 320) : null,
  }));
}
export type AdminImage = Awaited<ReturnType<typeof listProductImages>>[number];
