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
