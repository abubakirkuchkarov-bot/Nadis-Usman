import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import { exportRows, importRows, parseCsv, parseXlsx, rowsToCsv, rowsToXlsx } from "@/server/products-io";
import { notifyBackInStock } from "@/server/marketing";
import { setStock } from "@/server/inventory";
import { resetDb, seedCatalog } from "../support/db";

describe("product import / export", () => {
  beforeEach(async () => {
    await resetDb();
    await seedCatalog();
  });

  it("round-trips through CSV and XLSX", async () => {
    const rows = await exportRows({}, true);
    expect(rows.length).toBeGreaterThan(0);
    const fromCsv = parseCsv(rowsToCsv(rows));
    const fromXlsx = await parseXlsx(await rowsToXlsx(rows));
    expect(fromCsv).toHaveLength(rows.length);
    expect(fromXlsx).toHaveLength(rows.length);
    expect(fromCsv[0].variant_sku).toBe(rows[0].variant_sku);
    expect(fromXlsx[0].stock).toBe(rows[0].stock);
  });

  it("neutralises spreadsheet formulas in CSV export", async () => {
    await prisma.product.updateMany({ data: { nameRu: "=HYPERLINK(\"http://evil\")" } });
    const csv = rowsToCsv(await exportRows({}, false));
    expect(csv).not.toMatch(/,=HYPERLINK/);
    expect(csv).toContain("'=HYPERLINK");
  });

  it("creates new products and variants, updates stock with IMPORT movements", async () => {
    const csv = [
      "product_sku;name_ru;category_slug;price;status;color_code;size_code;stock",
      "NDS-DR-050;Новое платье;dresses;390000;ACTIVE;BLK;M;5",
      "NDS-DR-050;Новое платье;dresses;390000;ACTIVE;BEI;M;2",
      "NDS-DR-001;;;;;BLK;S;9",
    ].join("\n");
    const staff = await prisma.staffUser.create({ data: { email: "w@x.local", name: "W", role: "WAREHOUSE", passwordHash: "x" } });
    const r = await importRows(parseCsv(csv), staff.id, true);
    expect(r.errors).toEqual([]);
    expect(r.productsCreated).toBe(1);
    expect(r.productsUpdated).toBe(1);
    expect(r.variantsCreated).toBe(2);
    const v = await prisma.productVariant.findUniqueOrThrow({ where: { sku: "NDS-DR-050-BLK-M" } });
    expect(v.stock).toBe(5);
    const old = await prisma.productVariant.findUniqueOrThrow({ where: { sku: "NDS-DR-001-BLK-S" } });
    expect(old.stock).toBe(9);
    const mv = await prisma.inventoryMovement.findMany({ where: { reason: "IMPORT" } });
    expect(mv.length).toBe(3);
  });

  it("rejects the whole file when any row is invalid (nothing is written)", async () => {
    const csv = ["product_sku,name_ru,category_slug,price,color_code,size_code,stock", "NDS-DR-060,A,dresses,100000,BLK,M,1", "NDS-DR-061,B,dresses,100000,XXX,M,1", "NDS-DR-062,C,dresses,100000,BLK,M,-4"].join("\n");
    const r = await importRows(parseCsv(csv), "", true);
    expect(r.errors.length).toBe(2);
    expect(await prisma.product.count({ where: { sku: { in: ["NDS-DR-060", "NDS-DR-061"] } } })).toBe(0);
  });
});

describe("back-in-stock notifications", () => {
  beforeEach(async () => {
    await resetDb();
    await seedCatalog();
  });

  it("does not mark subscribers notified when no message could be sent", async () => {
    delete process.env.TELEGRAM_BOT_TOKEN;
    const v = await prisma.productVariant.findFirstOrThrow();
    await setStock(v.id, 0, null);
    await prisma.stockNotification.create({ data: { variantId: v.id, contact: "+998901112233" } });
    await setStock(v.id, 4, null);
    const r = await notifyBackInStock(v.id);
    expect(r).toEqual({ sent: 0, pending: 1 });
    const s = await prisma.stockNotification.findFirstOrThrow();
    expect(s.notifiedAt).toBeNull();
    const log = await prisma.notificationLog.findFirst({ where: { type: "stock.back.pending" } });
    expect(log?.status).toBe("SKIPPED");
  });
});
