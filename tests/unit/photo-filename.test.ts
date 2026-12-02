import { describe, it, expect } from "vitest";
import { matchFilename, normalizeName, type CatalogProduct } from "@/lib/photo-filename";

const catalog: CatalogProduct[] = [
  { id: "p1", sku: "NDS-DR-001", name: "Платье", colors: [{ id: "c-blk", code: "BLK" }, { id: "c-bei", code: "BEI" }] },
  { id: "p10", sku: "NDS-DR-0010", name: "Другое платье", colors: [{ id: "c-blk", code: "BLK" }] },
  { id: "p2", sku: "NDS-NM-001", name: "Намазник", colors: [{ id: "c-mlk", code: "MLK" }] },
];
const sizes = ["S", "M", "L", "XL", "ONE"];

describe("photo file names", () => {
  it("normalizes case, separators and duplicate suffixes", () => {
    expect(normalizeName("nds_dr_001 blk (1).JPG")).toBe("NDS-DR-001-BLK-1");
    expect(normalizeName("NDS-DR-001.BLK.2.heic")).toBe("NDS-DR-001-BLK-2");
  });

  it("finds product, colour and photo number", () => {
    expect(matchFilename("NDS-DR-001-BLK-2.jpg", catalog, sizes)).toMatchObject({ productId: "p1", colorId: "c-blk", index: 2 });
    expect(matchFilename("nds_dr_001 bei (3).jpeg", catalog, sizes)).toMatchObject({ productId: "p1", colorId: "c-bei", index: 3 });
    expect(matchFilename("NDS-DR-001.jpg", catalog, sizes)).toMatchObject({ productId: "p1", colorId: null, index: null });
    expect(matchFilename("NDS-DR-001-4.jpg", catalog, sizes)).toMatchObject({ productId: "p1", colorId: null, index: 4 });
  });

  it("accepts a variant SKU and ignores the size", () => {
    expect(matchFilename("NDS-DR-001-BLK-M-3.heic", catalog, sizes)).toMatchObject({ productId: "p1", colorId: "c-blk", index: 3 });
  });

  it("uses the longest SKU on a dash boundary, never a partial one", () => {
    expect(matchFilename("NDS-DR-0010-BLK.jpg", catalog, sizes)).toMatchObject({ productId: "p10" });
    expect(matchFilename("NDS-DR-0011.jpg", catalog, sizes)).toBeNull();
  });

  it("does not bind a colour the product does not have, and reports it", () => {
    const m = matchFilename("NDS-NM-001-BLK-1.jpg", catalog, sizes)!;
    expect(m).toMatchObject({ productId: "p2", colorId: null, index: 1 });
    expect(m.reason).toContain("не распознано: BLK");
  });

  it("leaves camera names unmatched", () => {
    expect(matchFilename("IMG_1234.HEIC", catalog, sizes)).toBeNull();
    expect(matchFilename("DSC00042.jpg", catalog, sizes)).toBeNull();
    expect(matchFilename(".jpg", catalog, sizes)).toBeNull();
  });
});
