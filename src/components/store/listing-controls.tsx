"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useStore } from "./store-provider";

type Opt = { value: string; label: string; hex?: string };

export function ListingControls({ total, sort, size, color, sizes, colors }: { total: string; sort: string; size: string; color: string; sizes: Opt[]; colors: Opt[] }) {
  const { dict } = useStore();
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const set = (k: string, v: string) => {
    const s = new URLSearchParams(sp.toString());
    if (v) s.set(k, v);
    else s.delete(k);
    s.delete("page");
    router.push(`${pathname}${s.toString() ? `?${s}` : ""}`, { scroll: false });
  };
  const sel = "h-10 border border-line bg-paper px-3 text-sm outline-none focus:border-ink";
  return (
    <div className="mb-8 flex flex-wrap items-center gap-2 border-y border-line py-3">
      <span className="mr-auto text-sm text-muted">{total}</span>
      <select aria-label={dict.common.size} className={sel} value={size} onChange={(e) => set("size", e.target.value)}>
        <option value="">{dict.common.allSizes}</option>
        {sizes.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
      </select>
      <select aria-label={dict.common.color} className={sel} value={color} onChange={(e) => set("color", e.target.value)}>
        <option value="">{dict.common.allColors}</option>
        {colors.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
      </select>
      <select aria-label={dict.common.sortBy} className={sel} value={sort} onChange={(e) => set("sort", e.target.value)}>
        <option value="new">{dict.common.sortNew}</option>
        <option value="popular">{dict.common.sortPopular}</option>
        <option value="price_asc">{dict.common.sortPriceAsc}</option>
        <option value="price_desc">{dict.common.sortPriceDesc}</option>
      </select>
      {(size || color) && (
        <button type="button" className="h-10 px-3 text-[12px] uppercase tracking-[0.12em] underline" onClick={() => router.push(pathname)}>
          {dict.common.reset}
        </button>
      )}
    </div>
  );
}
