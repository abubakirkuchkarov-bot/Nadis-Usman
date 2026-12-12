import { describe, it, expect, beforeEach, afterAll } from "vitest";
import sharp from "sharp";
import { prisma } from "@/server/db";
import { createOrder } from "@/server/orders/create";
import { deleteImage, processStoredImage, storeOriginal } from "@/server/media/service";
import { storage } from "@/server/media/storage";
import { resetDb, seedCatalog, checkoutInput } from "../support/db";

let cat: Awaited<ReturnType<typeof seedCatalog>>;
const kept: string[] = [];

beforeEach(async () => {
  await resetDb();
  cat = await seedCatalog();
});
afterAll(async () => {
  await Promise.allSettled(kept.map((k) => storage().delete(k)));
  await prisma.$disconnect();
});

async function addPhoto() {
  const buffer = await sharp({ create: { width: 900, height: 1200, channels: 3, background: "#a08060" } }).jpeg().toBuffer();
  const { id } = await storeOriginal({ productId: cat.product.id, buffer, originalName: "a.jpg" });
  await processStoredImage(id, buffer);
  return prisma.productImage.findUniqueOrThrow({ where: { id } });
}

describe("deleting a product photo", () => {
  it("keeps the file a placed order shows and removes the rest", async () => {
    const img = await addPhoto();
    const keys = img.renditions as Record<string, string>;
    const order = await createOrder({ input: checkoutInput(), lines: [{ variantId: cat.v("BLK", "M").id, quantity: 1 }] });
    const item = await prisma.orderItem.findFirstOrThrow({ where: { orderId: order.id } });
    const shown = Object.values(keys).find((k) => item.imageUrl?.endsWith(`/${k}`));
    expect(shown).toBeTruthy();
    kept.push(shown!);

    await deleteImage(img.id);
    expect(await prisma.productImage.count({ where: { id: img.id } })).toBe(0);
    await expect(storage().get(shown!)).resolves.toBeTruthy();
    for (const k of [img.originalKey, ...Object.values(keys).filter((k) => k !== shown)]) await expect(storage().get(k)).rejects.toBeTruthy();
  });

  it("removes every file when no order uses the photo", async () => {
    const img = await addPhoto();
    await deleteImage(img.id);
    for (const k of [img.originalKey, ...Object.values(img.renditions as Record<string, string>)]) await expect(storage().get(k)).rejects.toBeTruthy();
  });
});
