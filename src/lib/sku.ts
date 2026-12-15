/** Product SKU: NDS-DR-001. Variant SKU: NDS-DR-001-BLK-M */
export const PRODUCT_SKU_RE = /^[A-Z0-9]{2,6}(-[A-Z0-9]{1,8}){1,4}$/;

export function normalizeSku(s: string): string {
  return s.trim().toUpperCase().replace(/\s+/g, "-");
}

export function variantSku(productSku: string, colorCode: string, sizeCode: string): string {
  return `${normalizeSku(productSku)}-${normalizeSku(colorCode)}-${normalizeSku(sizeCode)}`;
}

const CYR: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "zh", з: "z", и: "i", й: "y", к: "k",
  л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "kh", ц: "ts",
  ч: "ch", ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya", ў: "o", қ: "q", ғ: "g", ҳ: "h",
};

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .split("")
    .map((c) => CYR[c] ?? c)
    .join("")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[‘’ʻʼ']/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

const NUMBERED = /^NDS-([A-Z]{2,4})-(\d{1,5})$/;

/**
 * Next free product SKU for a category, e.g. NDS-NK-004. The code (NK) is the one the category's
 * products already use; a category without such products gets one made from its slug that no other
 * category uses. The number continues after the highest one with that code anywhere in the shop.
 */
export function nextProductSku(slug: string, categorySkus: string[], allSkus: string[]): string {
  const count = new Map<string, number>();
  for (const s of categorySkus) {
    const m = NUMBERED.exec(s);
    if (m) count.set(m[1], (count.get(m[1]) ?? 0) + 1);
  }
  let code = [...count].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (!code) {
    const used = new Set(allSkus.map((s) => NUMBERED.exec(s)?.[1]).filter(Boolean));
    const letters = slug.toUpperCase().replace(/[^A-Z]/g, "") || "PR";
    const options = [letters.slice(0, 2), letters[0] + (letters.slice(1).replace(/[AEIOUY]/g, "")[0] ?? ""), letters.slice(0, 3), letters.slice(0, 4)];
    code = options.find((c) => c.length >= 2 && !used.has(c)) ?? letters.slice(0, 2).padEnd(2, "X");
  }
  const max = Math.max(0, ...allSkus.map((s) => NUMBERED.exec(s)).filter((m) => m?.[1] === code).map((m) => Number(m![2])));
  return `NDS-${code}-${String(max + 1).padStart(3, "0")}`;
}
