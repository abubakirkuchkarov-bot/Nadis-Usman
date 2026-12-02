import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma } from "./db";
import { AppError, Errors } from "./errors";
import { storage } from "./media/storage";
import { detectImageType, ImageError, makePreview } from "./media/process";
import { maxUploadBytes } from "./media/service";
import { publicMediaUrl } from "./media/urls";
import { matchFilename, type CatalogProduct } from "@/lib/photo-filename";

/**
 * Photo studio: bulk upload → suggestions → placement plan → apply.
 *
 *   inbox items ──► suggesters ──► PlacementPlan ──► (staff reviews) ──► applyPlacementPlan
 *
 * Every way of deciding where photos go (file names today; manual selection in the UI;
 * a future AI assistant that turns "these three go to the black Samarkand dress" into a
 * plan) produces the same validated PlacementPlan. applyPlacementPlan is the only code
 * that writes, so a new suggester never needs changes to storage, validation or the product
 * gallery. Suggestions are never applied without a human action, except the opt-in
 * "place by file name" mode, which only acts on exact SKU matches.
 */

// ---------------------------------------------------------------- inbox storage

export async function storeInboxOriginal(args: { buffer: Buffer; originalName: string; staffId: string }) {
  if (args.buffer.length > (await maxUploadBytes())) throw new ImageError("FILE_TOO_LARGE");
  const type = await detectImageType(args.buffer);
  const originalKey = `originals/inbox/${randomUUID()}.${type.ext}`;
  await storage().put(originalKey, args.buffer, type.mime);
  return prisma.photoInboxItem.create({
    data: { originalKey, originalName: args.originalName.slice(0, 200), mimeType: type.mime, sizeBytes: args.buffer.length, uploadedById: args.staffId },
  });
}

/** Registers an original the browser uploaded straight to S3/R2 (see the presign route). */
export async function registerInboxDirectUpload(args: { key: string; originalName: string; staffId: string }) {
  if (!/^originals\/inbox\/[0-9a-f-]{36}\.[a-z0-9]{2,5}$/.test(args.key)) throw new ImageError("UNSUPPORTED_TYPE");
  const buffer = await storage().get(args.key);
  try {
    if (buffer.length > (await maxUploadBytes())) throw new ImageError("FILE_TOO_LARGE");
    const type = await detectImageType(buffer);
    const item = await prisma.photoInboxItem.create({
      data: { originalKey: args.key, originalName: args.originalName.slice(0, 200), mimeType: type.mime, sizeBytes: buffer.length, uploadedById: args.staffId },
    });
    return { item, buffer };
  } catch (e) {
    await storage().delete(args.key).catch(() => {});
    throw e;
  }
}

/** Builds the small grid preview. Safe to run after the item was already placed or deleted. */
export async function processInboxPreview(itemId: string, originalBuffer?: Buffer) {
  const item = await prisma.photoInboxItem.findUnique({ where: { id: itemId } });
  if (!item) return;
  let previewKey: string | null = null;
  let data: { status: "READY" | "FAILED"; error: string | null; previewKey?: string; width?: number; height?: number };
  try {
    const buf = originalBuffer ?? (await storage().get(item.originalKey));
    const out = await makePreview(buf, item.mimeType);
    previewKey = `public/inbox/${item.id}-${Date.now().toString(36)}.webp`;
    await storage().put(previewKey, out.buffer, "image/webp");
    data = { status: "READY", error: null, previewKey, width: out.width, height: out.height };
  } catch (e) {
    data = { status: "FAILED", error: e instanceof ImageError ? e.code : "PROCESSING_FAILED" };
  }
  const { count } = await prisma.photoInboxItem.updateMany({ where: { id: itemId }, data });
  // Placed or deleted while we were working: drop the orphaned preview.
  if (!count && previewKey) await storage().delete(previewKey).catch(() => {});
}

export async function listInbox() {
  const items = await prisma.photoInboxItem.findMany({ orderBy: { createdAt: "asc" }, take: 500 });
  // Files upload in parallel, so arrival order is random: show them in natural file-name order
  // (IMG_2 before IMG_10), which is the camera's shooting order.
  items.sort((a, b) => a.originalName.localeCompare(b.originalName, undefined, { numeric: true, sensitivity: "base" }));
  return items.map((i) => ({
    id: i.id,
    name: i.originalName,
    status: i.status,
    error: i.error,
    sizeBytes: i.sizeBytes,
    width: i.width,
    height: i.height,
    preview: i.previewKey ? publicMediaUrl(i.previewKey) : null,
    createdAt: i.createdAt.toISOString(),
  }));
}
export type InboxItem = Awaited<ReturnType<typeof listInbox>>[number];

export async function deleteInboxItems(ids: string[]) {
  const items = await prisma.photoInboxItem.findMany({ where: { id: { in: ids } } });
  await prisma.photoInboxItem.deleteMany({ where: { id: { in: items.map((i) => i.id) } } });
  await Promise.allSettled(items.flatMap((i) => [i.originalKey, i.previewKey].filter(Boolean) as string[]).map((k) => storage().delete(k)));
  return items.length;
}

// ---------------------------------------------------------------- catalog index

export async function loadCatalog(): Promise<{ products: CatalogProduct[]; sizeCodes: string[] }> {
  const [products, sizes] = await Promise.all([
    prisma.product.findMany({
      where: { status: { not: "ARCHIVED" } },
      select: { id: true, sku: true, nameRu: true, variants: { select: { color: { select: { id: true, code: true, nameRu: true } } } } },
      orderBy: { sku: "asc" },
    }),
    prisma.size.findMany({ select: { code: true } }),
  ]);
  return {
    products: products.map((p) => {
      const colors = new Map<string, { id: string; code: string; name: string }>();
      for (const v of p.variants) colors.set(v.color.id, { id: v.color.id, code: v.color.code, name: v.color.nameRu });
      return { id: p.id, sku: p.sku, name: p.nameRu, colors: [...colors.values()] };
    }),
    sizeCodes: sizes.map((s) => s.code),
  };
}

// ---------------------------------------------------------------- suggestions

export type PlacementSuggestion = {
  itemId: string;
  productId: string;
  colorId: string | null;
  /** Ordering hint inside one product (photo number from the name, etc.). */
  order: number | null;
  /** Photos with the same group stay together (colour code); "" = all colours, placed first. */
  group?: string;
  source: string;
  confidence: number; // 0..1
  reason: string;
};

type SuggestItem = { id: string; name: string };

/** A source of placement suggestions. A future AI assistant implements this same interface. */
export interface PlacementSuggester {
  name: string;
  suggest(items: SuggestItem[], catalog: { products: CatalogProduct[]; sizeCodes: string[] }): Promise<PlacementSuggestion[]>;
}

export const filenameSuggester: PlacementSuggester = {
  name: "filename",
  async suggest(items, catalog) {
    const out: PlacementSuggestion[] = [];
    for (const it of items) {
      const m = matchFilename(it.name, catalog.products, catalog.sizeCodes);
      if (m) out.push({ itemId: it.id, productId: m.productId, colorId: m.colorId, order: m.index, group: m.colorCode ?? "", source: "filename", confidence: m.colorId || m.index !== null ? 1 : 0.9, reason: m.reason });
    }
    return out;
  },
};

const SUGGESTERS: PlacementSuggester[] = [filenameSuggester];

/** Best suggestion per inbox item (highest confidence across suggesters). */
export async function suggestPlacements(itemIds?: string[]): Promise<PlacementSuggestion[]> {
  const items = await prisma.photoInboxItem.findMany({
    where: { status: { not: "FAILED" }, ...(itemIds ? { id: { in: itemIds } } : {}) },
    select: { id: true, originalName: true },
  });
  if (!items.length) return [];
  const catalog = await loadCatalog();
  const best = new Map<string, PlacementSuggestion>();
  for (const s of SUGGESTERS) {
    for (const sug of await s.suggest(items.map((i) => ({ id: i.id, name: i.originalName })), catalog)) {
      const prev = best.get(sug.itemId);
      if (!prev || sug.confidence > prev.confidence) best.set(sug.itemId, sug);
    }
  }
  return [...best.values()];
}

// ---------------------------------------------------------------- plan + apply

export const placementPlanSchema = z.object({
  placements: z
    .array(
      z.object({
        itemId: z.string().min(1).max(40),
        productId: z.string().min(1).max(40),
        colorId: z.string().min(1).max(40).nullable(),
        /** Make this photo the product's main photo (replaces the current one). */
        makePrimary: z.boolean().optional(),
      }),
    )
    .min(1)
    .max(500),
});
export type PlacementPlan = z.infer<typeof placementPlanSchema>;

/** Turns suggestions into a plan: per product, all-colour photos first, then each colour together, by photo number, then file name. */
export function planFromSuggestions(suggestions: PlacementSuggestion[], names: Map<string, string>): PlacementPlan {
  const sorted = [...suggestions].sort((a, b) =>
    a.productId !== b.productId
      ? a.productId.localeCompare(b.productId)
      : (a.group ?? "").localeCompare(b.group ?? "") ||
        (a.order ?? 1e9) - (b.order ?? 1e9) || (names.get(a.itemId) ?? "").localeCompare(names.get(b.itemId) ?? "", undefined, { numeric: true }),
  );
  return { placements: sorted.map((s) => ({ itemId: s.itemId, productId: s.productId, colorId: s.colorId })) };
}

/**
 * The single write path. Validates the whole plan first (items still in the inbox and
 * decodable, products exist, colour belongs to the product), then moves every photo in
 * one transaction. Photos are appended after the product's existing ones, in plan order.
 * The first photo becomes the main one only if the product has none (or makePrimary is set).
 * Returns the new ProductImage ids; the caller generates renditions for them.
 */
export async function applyPlacementPlan(input: PlacementPlan) {
  const plan = placementPlanSchema.parse(input);
  const itemIds = plan.placements.map((p) => p.itemId);
  if (new Set(itemIds).size !== itemIds.length) throw Errors.invalid("DUPLICATE_ITEM");

  const productIds = [...new Set(plan.placements.map((p) => p.productId))];
  const products = await prisma.product.findMany({ where: { id: { in: productIds } }, select: { id: true, variants: { select: { colorId: true } } } });
  if (products.length !== productIds.length) throw Errors.invalid("PRODUCT_NOT_FOUND");
  const colorsOf = new Map(products.map((p) => [p.id, new Set(p.variants.map((v) => v.colorId))]));
  for (const p of plan.placements) {
    if (p.colorId && !colorsOf.get(p.productId)!.has(p.colorId)) throw Errors.invalid("COLOR_NOT_IN_PRODUCT", { itemId: p.itemId });
  }

  const created = await prisma.$transaction(async (tx) => {
    const items = await tx.photoInboxItem.findMany({ where: { id: { in: itemIds } } });
    const byId = new Map(items.map((i) => [i.id, i]));
    for (const id of itemIds) {
      const it = byId.get(id);
      if (!it) throw new AppError("ITEM_ALREADY_PLACED", 409, { itemId: id });
      if (it.status === "FAILED") throw Errors.invalid("ITEM_BROKEN", { itemId: id, name: it.originalName });
    }
    const out: { itemId: string; imageId: string; productId: string }[] = [];
    const state = new Map<string, { next: number; hasPrimary: boolean }>();
    for (const productId of productIds) {
      // Serialises concurrent placements on the same product so sort order stays consistent.
      await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "id" = ${productId} FOR UPDATE`;
      const agg = await tx.productImage.aggregate({ where: { productId }, _max: { sortOrder: true } });
      const hasPrimary = (await tx.productImage.count({ where: { productId, isPrimary: true } })) > 0;
      state.set(productId, { next: (agg._max.sortOrder ?? -1) + 1, hasPrimary });
    }
    for (const p of plan.placements) {
      const it = byId.get(p.itemId)!;
      // Claim the inbox row first: a concurrent apply of the same photo fails instead of duplicating it.
      const { count } = await tx.photoInboxItem.deleteMany({ where: { id: it.id } });
      if (!count) throw new AppError("ITEM_ALREADY_PLACED", 409, { itemId: it.id });
      const st = state.get(p.productId)!;
      const primary = Boolean(p.makePrimary) || !st.hasPrimary;
      if (primary && st.hasPrimary) await tx.productImage.updateMany({ where: { productId: p.productId, isPrimary: true }, data: { isPrimary: false } });
      const img = await tx.productImage.create({
        data: {
          productId: p.productId,
          colorId: p.colorId,
          originalKey: it.originalKey,
          originalName: it.originalName,
          mimeType: it.mimeType,
          sizeBytes: it.sizeBytes,
          sortOrder: st.next++,
          isPrimary: primary,
          status: "PROCESSING",
        },
      });
      if (primary) st.hasPrimary = true;
      out.push({ itemId: it.id, imageId: img.id, productId: p.productId });
    }
    return { out, previews: items.map((i) => i.previewKey).filter(Boolean) as string[] };
  });

  await Promise.allSettled(created.previews.map((k) => storage().delete(k)));
  return created.out;
}

/** Places every inbox photo whose file name names an existing product SKU. */
export async function autoPlaceByFilename(itemIds?: string[]) {
  const suggestions = (await suggestPlacements(itemIds)).filter((s) => s.source === "filename");
  if (!suggestions.length) return [];
  const names = new Map(
    (await prisma.photoInboxItem.findMany({ where: { id: { in: suggestions.map((s) => s.itemId) } }, select: { id: true, originalName: true } })).map((i) => [i.id, i.originalName]),
  );
  return applyPlacementPlan(planFromSuggestions(suggestions, names));
}
