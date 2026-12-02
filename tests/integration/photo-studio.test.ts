import { describe, it, expect, beforeEach, afterAll } from "vitest";
import sharp from "sharp";
import { prisma } from "@/server/db";
import { resetDb, seedCatalog } from "../support/db";
import {
  applyPlacementPlan,
  autoPlaceByFilename,
  deleteInboxItems,
  processInboxPreview,
  storeInboxOriginal,
  suggestPlacements,
} from "@/server/photo-studio";
import { processStoredImage } from "@/server/media/service";
import { storage } from "@/server/media/storage";

let cat: Awaited<ReturnType<typeof seedCatalog>>;
let staffId: string;
const jpeg = (w = 600, h = 800) => sharp({ create: { width: w, height: h, channels: 3, background: { r: 120, g: 100, b: 90 } } }).jpeg().toBuffer();

async function upload(name: string, buf?: Buffer) {
  const buffer = buf ?? (await jpeg());
  const item = await storeInboxOriginal({ buffer, originalName: name, staffId });
  await processInboxPreview(item.id, buffer);
  return item.id;
}

beforeEach(async () => {
  await resetDb();
  cat = await seedCatalog();
  staffId = (await prisma.staffUser.create({ data: { email: "w@t.local", name: "W", passwordHash: "x", role: "WAREHOUSE" } })).id;
});
afterAll(async () => {
  const keys = (await prisma.productImage.findMany()).map((i) => i.originalKey);
  await Promise.allSettled(keys.map((k) => storage().delete(k)));
  await prisma.$disconnect();
});

describe("photo studio", () => {
  it("stores originals, builds previews and rejects non-images", async () => {
    const id = await upload("IMG_0001.jpg");
    const item = await prisma.photoInboxItem.findUniqueOrThrow({ where: { id } });
    expect(item).toMatchObject({ status: "READY", mimeType: "image/jpeg", width: 600, height: 800 });
    expect(item.originalKey).toMatch(/^originals\/inbox\//);
    await expect(storeInboxOriginal({ buffer: Buffer.from("%PDF-1.4 fake"), originalName: "x.jpg", staffId })).rejects.toMatchObject({ code: "UNSUPPORTED_TYPE" });
    const tiny = await upload("small.jpg", await jpeg(100, 100));
    expect((await prisma.photoInboxItem.findUniqueOrThrow({ where: { id: tiny } })).status).toBe("FAILED");
  });

  it("auto-places by file name in photo-number order, colour bound, first becomes main", async () => {
    const a3 = await upload("NDS-DR-001-BLK-3.jpg");
    const a1 = await upload("nds_dr_001 blk (1).jpg");
    const b = await upload("NDS-DR-001-BEI.jpg");
    const all = await upload("NDS-DR-001-2.jpg");
    const other = await upload("IMG_5555.jpg");
    const prayer = await upload("NDS-NM-001-2.jpg");

    const sug = await suggestPlacements();
    expect(sug.map((s) => s.itemId).sort()).toEqual([a3, a1, b, all, prayer].sort());

    const placed = await autoPlaceByFilename();
    expect(placed).toHaveLength(5);
    expect((await prisma.photoInboxItem.findMany()).map((i) => i.id)).toEqual([other]);

    const imgs = await prisma.productImage.findMany({ where: { productId: cat.product.id }, orderBy: { sortOrder: "asc" }, include: { color: true } });
    // All-colour photos first, then each colour together (by code), by photo number inside a colour.
    expect(imgs.map((i) => [i.originalName, i.color?.code ?? null, i.isPrimary])).toEqual([
      ["NDS-DR-001-2.jpg", null, true],
      ["NDS-DR-001-BEI.jpg", "BEI", false],
      ["nds_dr_001 blk (1).jpg", "BLK", false],
      ["NDS-DR-001-BLK-3.jpg", "BLK", false],
    ]);
    // The stored original is reused and turns into normal web renditions.
    await processStoredImage(imgs[0].id);
    expect((await prisma.productImage.findUniqueOrThrow({ where: { id: imgs[0].id } })).status).toBe("READY");
    expect((await prisma.productImage.count({ where: { productId: cat.prayer.id, isPrimary: true } }))).toBe(1);
  });

  it("manual plan appends after existing photos and keeps the current main photo unless asked", async () => {
    const first = await upload("IMG_1.jpg");
    await applyPlacementPlan({ placements: [{ itemId: first, productId: cat.product.id, colorId: null }] });
    const x = await upload("IMG_2.jpg");
    const y = await upload("IMG_3.jpg");
    const blk = cat.v("BLK", "M").colorId;
    await applyPlacementPlan({ placements: [{ itemId: x, productId: cat.product.id, colorId: blk }, { itemId: y, productId: cat.product.id, colorId: blk }] });
    let imgs = await prisma.productImage.findMany({ where: { productId: cat.product.id }, orderBy: { sortOrder: "asc" } });
    expect(imgs.map((i) => [i.originalName, i.sortOrder, i.isPrimary])).toEqual([["IMG_1.jpg", 0, true], ["IMG_2.jpg", 1, false], ["IMG_3.jpg", 2, false]]);

    const z = await upload("IMG_4.jpg");
    await applyPlacementPlan({ placements: [{ itemId: z, productId: cat.product.id, colorId: null, makePrimary: true }] });
    imgs = await prisma.productImage.findMany({ where: { productId: cat.product.id, isPrimary: true } });
    expect(imgs.map((i) => i.originalName)).toEqual(["IMG_4.jpg"]);
  });

  it("rejects bad plans without changing anything", async () => {
    const a = await upload("IMG_A.jpg");
    const broken = await upload("tiny.jpg", await jpeg(50, 50));
    const mlk = await prisma.color.create({ data: { code: "MLK", nameRu: "Молочный", nameUz: "Sutli", nameEn: "Milk" } });
    await expect(applyPlacementPlan({ placements: [{ itemId: a, productId: cat.product.id, colorId: mlk.id }] })).rejects.toMatchObject({ code: "COLOR_NOT_IN_PRODUCT" });
    await expect(applyPlacementPlan({ placements: [{ itemId: a, productId: "missing", colorId: null }] })).rejects.toMatchObject({ code: "PRODUCT_NOT_FOUND" });
    await expect(applyPlacementPlan({ placements: [{ itemId: a, productId: cat.product.id, colorId: null }, { itemId: a, productId: cat.product.id, colorId: null }] })).rejects.toMatchObject({ code: "DUPLICATE_ITEM" });
    await expect(
      applyPlacementPlan({ placements: [{ itemId: a, productId: cat.product.id, colorId: null }, { itemId: broken, productId: cat.product.id, colorId: null }] }),
    ).rejects.toMatchObject({ code: "ITEM_BROKEN" });
    expect(await prisma.productImage.count()).toBe(0);
    expect(await prisma.photoInboxItem.count()).toBe(2);
  });

  it("the same photo cannot be placed twice, even concurrently", async () => {
    const a = await upload("IMG_X.jpg");
    const plan = { placements: [{ itemId: a, productId: cat.product.id, colorId: null }] };
    const res = await Promise.allSettled([applyPlacementPlan(plan), applyPlacementPlan(plan)]);
    expect(res.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(res.find((r) => r.status === "rejected")).toMatchObject({ reason: { code: "ITEM_ALREADY_PLACED" } });
    expect(await prisma.productImage.count()).toBe(1);
  });

  it("delete removes the inbox row and its files", async () => {
    const a = await upload("IMG_DEL.jpg");
    const item = await prisma.photoInboxItem.findUniqueOrThrow({ where: { id: a } });
    expect(await deleteInboxItems([a])).toBe(1);
    expect(await prisma.photoInboxItem.count()).toBe(0);
    await expect(storage().get(item.originalKey)).rejects.toBeTruthy();
    await expect(storage().get(item.previewKey!)).rejects.toBeTruthy();
  });
});
