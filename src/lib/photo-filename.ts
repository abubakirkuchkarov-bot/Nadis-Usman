/**
 * Recognises where a photo belongs from its file name. Pure function, no I/O.
 *
 * Supported names (case, spaces, "_" and "." separators do not matter):
 *   NDS-DR-001.jpg              → product NDS-DR-001, all colours
 *   NDS-DR-001-BLK.jpg          → product NDS-DR-001, colour BLK
 *   NDS-DR-001-BLK-2.jpg        → … second photo of that colour
 *   NDS-DR-001-BLK-M-3.heic     → variant SKU + number (size is ignored: photos belong to a colour)
 *   nds_dr_001 blk (1).jpg      → same as NDS-DR-001-BLK-1
 */

export type CatalogProduct = { id: string; sku: string; name: string; colors: { id: string; code: string }[] };

export type FilenameMatch = {
  productId: string;
  productSku: string;
  colorId: string | null;
  colorCode: string | null;
  /** Photo number from the name (…-2.jpg → 2), used for ordering. */
  index: number | null;
  /** Human-readable explanation, shown to staff next to the suggestion. */
  reason: string;
};

export function normalizeName(fileName: string): string {
  return fileName
    .replace(/\.[a-z0-9]{2,5}$/i, "")
    .toUpperCase()
    .replace(/[()[\]]/g, " ")
    .replace(/[\s_.]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export function matchFilename(fileName: string, catalog: CatalogProduct[], sizeCodes: string[] = []): FilenameMatch | null {
  const name = normalizeName(fileName);
  if (!name) return null;
  // Longest product SKU that the name starts with, on a "-" boundary.
  let product: CatalogProduct | null = null;
  for (const p of catalog) {
    const sku = normalizeName(p.sku);
    if (!sku) continue;
    if ((name === sku || name.startsWith(sku + "-")) && (!product || sku.length > normalizeName(product.sku).length)) product = p;
  }
  if (!product) return null;

  const rest = name.slice(normalizeName(product.sku).length).split("-").filter(Boolean);
  const sizes = new Set(sizeCodes.map((s) => s.toUpperCase()));
  let color: { id: string; code: string } | null = null;
  let index: number | null = null;
  const unknown: string[] = [];
  for (const token of rest) {
    const c: { id: string; code: string } | undefined = !color ? product.colors.find((x) => x.code.toUpperCase() === token) : undefined;
    if (c) color = c;
    else if (/^\d{1,3}$/.test(token) && index === null) index = Number(token);
    else if (sizes.has(token)) continue;
    else unknown.push(token);
  }
  const parts = [`артикул ${product.sku}`];
  if (color) parts.push(`цвет ${color.code}`);
  if (index !== null) parts.push(`фото №${index}`);
  if (unknown.length) parts.push(`не распознано: ${unknown.join(", ")}`);
  return { productId: product.id, productSku: product.sku, colorId: color?.id ?? null, colorCode: color?.code ?? null, index, reason: parts.join(" · ") };
}
