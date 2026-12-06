import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { UZ } from "@/lib/admin-i18n/uz";
import { translate, makeT, isAdminLang } from "@/lib/admin-i18n";

/** Everything that renders inside the admin panel or returns messages to it. */
const SOURCES = [
  "src/app/admin",
  "src/components/admin",
  "src/lib/admin-i18n",
  "src/server/admin-action.ts",
  "src/server/admin-lang.ts",
  "src/server/products-io.ts",
  "src/lib/staff-notify.ts",
];

function files(p: string): string[] {
  const abs = path.resolve(p);
  if (!fs.existsSync(abs)) return [];
  if (fs.statSync(abs).isFile()) return [abs];
  return fs.readdirSync(abs).flatMap((f) => files(path.join(p, f)));
}

/** Phrases passed to t("…"), tk("…") or adminTitle("…"). */
function usedKeys() {
  const re = /\b(?:t|tk|adminTitle)\(\s*"((?:[^"\\]|\\.)*)"/g;
  const keys = new Map<string, string>();
  for (const f of SOURCES.flatMap(files).filter((f) => /\.tsx?$/.test(f))) {
    for (const m of fs.readFileSync(f, "utf8").matchAll(re)) {
      const key = JSON.parse(`"${m[1]}"`) as string;
      if (/[А-Яа-яЁё]/.test(key)) keys.set(key, path.relative(process.cwd(), f));
    }
  }
  return keys;
}

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("admin interface language (RU / UZ)", () => {
  const keys = usedKeys();

  it("finds the admin phrases", () => {
    expect(keys.size).toBeGreaterThan(300);
  });

  it("has an Uzbek translation for every phrase used in the admin", () => {
    const missing = [...keys].filter(([k]) => !(k in UZ)).map(([k, f]) => `${f}: ${k}`);
    expect(missing).toEqual([]);
  });

  it("keeps the same {placeholders} in translations", () => {
    const broken = Object.entries(UZ).filter(([k, v]) => placeholders(k).join() !== placeholders(v).join());
    expect(broken).toEqual([]);
  });

  it("writes Uzbek in Latin script", () => {
    const cyrillic = Object.entries(UZ).filter(([k, v]) => /[А-Яа-яЁё]/.test(v) && !/[«»]/.test(v) && !k.includes("Хиджабы"));
    expect(cyrillic).toEqual([]);
  });

  it("translates with variables and falls back to Russian", () => {
    expect(translate("ru", "Найдено: {n}", { n: 5 })).toBe("Найдено: 5");
    expect(translate("uz", "Найдено: {n}", { n: 5 })).toBe("Topildi: 5");
    expect(translate("uz", "Фраза без перевода")).toBe("Фраза без перевода");
    expect(makeT("uz")("Заказы")).toBe("Buyurtmalar");
  });

  it("accepts only known languages", () => {
    expect(isAdminLang("uz")).toBe(true);
    expect(isAdminLang("en")).toBe(false);
    expect(isAdminLang(undefined)).toBe(false);
  });
});
