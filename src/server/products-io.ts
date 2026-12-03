import { tk } from "@/lib/admin-i18n";
import "server-only";
import ExcelJS from "exceljs";
import { prisma } from "./db";
import { normalizeSku, PRODUCT_SKU_RE, slugify, variantSku } from "@/lib/sku";
import { changeStock } from "./inventory";
import type { Prisma } from "@/generated/prisma/client";

/** One row per variant. The same columns are used for export and import. */
export const IO_COLUMNS = [
  "product_sku", "variant_sku", "name_ru", "name_uz", "name_en", "category_slug", "price", "compare_at_price", "cost_price",
  "status", "color_code", "size_code", "stock", "description_ru", "description_uz", "description_en",
] as const;
type Row = Partial<Record<(typeof IO_COLUMNS)[number], string>>;

export async function exportRows(where: Prisma.ProductWhereInput, includeCost: boolean) {
  const products = await prisma.product.findMany({
    where,
    orderBy: { sku: "asc" },
    include: { category: true, variants: { include: { color: true, size: true }, orderBy: [{ color: { sortOrder: "asc" } }, { size: { sortOrder: "asc" } }] } },
  });
  const rows: Row[] = [];
  for (const p of products) {
    const base: Row = {
      product_sku: p.sku, name_ru: p.nameRu, name_uz: p.nameUz, name_en: p.nameEn, category_slug: p.category.slug,
      price: String(p.price), compare_at_price: p.compareAtPrice ? String(p.compareAtPrice) : "",
      cost_price: includeCost && p.costPrice != null ? String(p.costPrice) : "", status: p.status,
      description_ru: p.descriptionRu, description_uz: p.descriptionUz, description_en: p.descriptionEn,
    };
    if (!p.variants.length) rows.push(base);
    for (const v of p.variants) rows.push({ ...base, variant_sku: v.sku, color_code: v.color.code, size_code: v.size.code, stock: String(v.stock) });
  }
  return rows;
}

export async function rowsToXlsx(rows: Row[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("products");
  ws.columns = IO_COLUMNS.map((c) => ({ header: c, key: c, width: c.startsWith("description") ? 40 : 16 }));
  for (const r of rows) ws.addRow(r);
  ws.getRow(1).font = { bold: true };
  return Buffer.from(await wb.xlsx.writeBuffer());
}

function csvCell(v: string) {
  // Prevent CSV/formula injection when opened in Excel.
  const safe = /^[=+\-@\t\r]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v) ? `'${v}` : v;
  return /[",\n\r;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function rowsToCsv(rows: Row[]): string {
  return "﻿" + [IO_COLUMNS.join(","), ...rows.map((r) => IO_COLUMNS.map((c) => csvCell(r[c] ?? "")).join(","))].join("\r\n");
}

export function parseCsv(text: string): Row[] {
  text = text.replace(/^﻿/, "");
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const delim = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const records: string[][] = [];
  let rec: string[] = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === delim) { rec.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      rec.push(cell); records.push(rec); rec = []; cell = "";
    } else cell += ch;
  }
  if (cell || rec.length) { rec.push(cell); records.push(rec); }
  return toRows(records);
}

export async function parseXlsx(buf: Buffer): Promise<Row[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  const ws = wb.worksheets[0];
  if (!ws) return [];
  const records: string[][] = [];
  ws.eachRow({ includeEmpty: false }, (row) => {
    const vals: string[] = [];
    for (let c = 1; c <= ws.columnCount; c++) {
      const v = row.getCell(c).value;
      vals.push(v == null ? "" : typeof v === "object" && "text" in v ? String(v.text) : typeof v === "object" && "result" in v ? String(v.result ?? "") : String(v));
    }
    records.push(vals);
  });
  return toRows(records);
}

function toRows(records: string[][]): Row[] {
  const [head, ...body] = records.filter((r) => r.some((c) => c.trim()));
  if (!head) return [];
  const keys = head.map((h) => h.trim().toLowerCase().replace(/^'/, ""));
  return body.map((r) => {
    const o: Row = {};
    keys.forEach((k, i) => { if ((IO_COLUMNS as readonly string[]).includes(k)) o[k as keyof Row] = (r[i] ?? "").trim().replace(/^'(?=[=+\-@])/, ""); });
    return o;
  });
}

export type ImportReport = { productsCreated: number; productsUpdated: number; variantsCreated: number; stockChanged: number; errors: string[]; restocked: string[] };

const toInt = (s: string | undefined) => (s && s.trim() !== "" ? Number(s.replace(/\s/g, "")) : null);

/**
 * Upserts products and variants by SKU. The whole file is validated first; if any
 * row is invalid nothing is written. Stock changes are recorded as inventory movements.
 */
export async function importRows(rows: Row[], staffId: string, includeCost: boolean): Promise<ImportReport> {
  const report: ImportReport = { productsCreated: 0, productsUpdated: 0, variantsCreated: 0, stockChanged: 0, errors: [], restocked: [] };
  if (!rows.length) { report.errors.push("Файл пустой или нет строки заголовков."); return report; }
  if (rows.length > 5000) { report.errors.push("Слишком много строк (максимум 5000)."); return report; }
  const [categories, colors, sizes] = await Promise.all([prisma.category.findMany(), prisma.color.findMany(), prisma.size.findMany()]);
  const catBySlug = new Map(categories.map((c) => [c.slug, c]));
  const colorByCode = new Map(colors.map((c) => [c.code.toUpperCase(), c]));
  const sizeByCode = new Map(sizes.map((s) => [s.code.toUpperCase(), s]));

  type P = { sku: string; data: Row; variants: { colorId: string; sizeId: string; colorCode: string; sizeCode: string; stock: number | null }[] };
  const products = new Map<string, P>();
  rows.forEach((r, idx) => {
    const line = idx + 2;
    const sku = normalizeSku(r.product_sku ?? "");
    if (!sku) return report.errors.push(`Строка ${line}: нет product_sku`);
    if (!PRODUCT_SKU_RE.test(sku)) return report.errors.push(`Строка ${line}: неверный артикул ${sku}`);
    let p = products.get(sku);
    if (!p) {
      p = { sku, data: r, variants: [] };
      products.set(sku, p);
      const price = toInt(r.price);
      if (r.price !== undefined && r.price !== "" && (price === null || !Number.isInteger(price) || price <= 0)) report.errors.push(`Строка ${line}: неверная цена`);
      if (r.category_slug && !catBySlug.has(r.category_slug)) report.errors.push(`Строка ${line}: категория «${r.category_slug}» не найдена`);
      if (r.status && !["DRAFT", "ACTIVE", "ARCHIVED"].includes(r.status.toUpperCase())) report.errors.push(`Строка ${line}: статус должен быть DRAFT/ACTIVE/ARCHIVED`);
    }
    if (r.color_code || r.size_code) {
      const c = colorByCode.get((r.color_code ?? "").toUpperCase());
      const s = sizeByCode.get((r.size_code ?? "").toUpperCase());
      if (!c) return report.errors.push(`Строка ${line}: цвет «${r.color_code}» не найден (добавьте его в Категории → Цвета)`);
      if (!s) return report.errors.push(`Строка ${line}: размер «${r.size_code}» не найден`);
      const stock = toInt(r.stock);
      if (stock !== null && (!Number.isInteger(stock) || stock < 0)) return report.errors.push(`Строка ${line}: остаток должен быть целым ≥ 0`);
      p.variants.push({ colorId: c.id, sizeId: s.id, colorCode: c.code, sizeCode: s.code, stock });
    }
  });
  if (report.errors.length) return report;

  await prisma.$transaction(async (tx) => {
    for (const p of products.values()) {
      const r = p.data;
      const existing = await tx.product.findUnique({ where: { sku: p.sku } });
      const fields = {
        ...(r.name_ru ? { nameRu: r.name_ru } : {}),
        ...(r.name_uz !== undefined && r.name_uz !== "" ? { nameUz: r.name_uz } : {}),
        ...(r.name_en !== undefined && r.name_en !== "" ? { nameEn: r.name_en } : {}),
        ...(r.description_ru ? { descriptionRu: r.description_ru } : {}),
        ...(r.description_uz ? { descriptionUz: r.description_uz } : {}),
        ...(r.description_en ? { descriptionEn: r.description_en } : {}),
        ...(r.category_slug ? { categoryId: catBySlug.get(r.category_slug)!.id } : {}),
        ...(r.price ? { price: toInt(r.price)! } : {}),
        ...(r.compare_at_price !== undefined ? { compareAtPrice: toInt(r.compare_at_price) } : {}),
        ...(includeCost && r.cost_price !== undefined ? { costPrice: toInt(r.cost_price) } : {}),
        ...(r.status ? { status: r.status.toUpperCase() as "DRAFT" | "ACTIVE" | "ARCHIVED" } : {}),
      };
      let productId: string;
      if (existing) {
        await tx.product.update({ where: { id: existing.id }, data: { ...fields, ...(fields.status === "ACTIVE" && !existing.publishedAt ? { publishedAt: new Date() } : {}) } });
        productId = existing.id;
        report.productsUpdated++;
      } else {
        if (!r.name_ru || !r.category_slug || !r.price) throw new ImportAbort(`${p.sku}: для нового товара обязательны name_ru, category_slug, price`);
        let slug = slugify(r.name_en || r.name_ru) || p.sku.toLowerCase();
        if (await tx.product.findUnique({ where: { slug } })) slug = `${slug}-${slugify(p.sku)}`;
        const created = await tx.product.create({
          data: {
            sku: p.sku, slug, nameRu: r.name_ru, nameUz: r.name_uz || "", nameEn: r.name_en || "",
            categoryId: catBySlug.get(r.category_slug)!.id, price: toInt(r.price)!, ...fields,
            publishedAt: fields.status === "ACTIVE" ? new Date() : null,
          },
        });
        productId = created.id;
        report.productsCreated++;
      }
      for (const v of p.variants) {
        let variant = await tx.productVariant.findUnique({ where: { productId_colorId_sizeId: { productId, colorId: v.colorId, sizeId: v.sizeId } } });
        if (!variant) {
          variant = await tx.productVariant.create({ data: { productId, colorId: v.colorId, sizeId: v.sizeId, sku: variantSku(p.sku, v.colorCode, v.sizeCode), stock: 0 } });
          report.variantsCreated++;
        }
        if (v.stock !== null && v.stock !== variant.stock) {
          await changeStock(tx, { variantId: variant.id, delta: v.stock - variant.stock, reason: "IMPORT", staffId, note: tk("Импорт файла") });
          report.stockChanged++;
          if (variant.stock === 0) report.restocked.push(variant.id);
        }
      }
    }
  }, { timeout: 120_000 }).catch((e) => {
    Object.assign(report, { productsCreated: 0, productsUpdated: 0, variantsCreated: 0, stockChanged: 0, restocked: [] });
    if (e instanceof ImportAbort) report.errors.push(e.message);
    else throw e;
  });
  return report;
}

class ImportAbort extends Error {}
