"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { apiFetch, useStore } from "./store-provider";
import { Quantity } from "./quantity";
import { WishlistButton } from "./wishlist-button";
import { formatMoney, discountPercent } from "@/lib/format";
import { errorText, fmt } from "@/lib/i18n";
import { track } from "@/lib/analytics";
import { IconTelegram } from "../ui/icons";
import type { CartView } from "@/server/cart";

export type PdpData = {
  id: string;
  sku: string;
  name: string;
  description: string;
  price: number;
  compareAtPrice: number | null;
  isNew: boolean;
  categoryName: string;
  telegram: string;
  images: { id: string; colorId: string | null; src: string; srcSet: string; blur: string | null; alt: string; width: number | null; height: number | null }[];
  colors: { code: string; id: string; name: string; hex: string }[];
  sizes: { code: string; label: string; sort: number }[];
  variants: { id: string; sku: string; color: string; size: string; stock: number; price: number }[];
};

export function ProductDetail({ data }: { data: PdpData }) {
  const { dict, locale, setCart, setCartOpen, toast } = useStore();
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();

  // Selection lives in the URL so it survives language switches and can be shared.
  const initialColor = data.colors.find((c) => c.code === sp.get("color"))?.code ?? (data.colors.length === 1 ? data.colors[0].code : data.colors.find((c) => data.variants.some((v) => v.color === c.code && v.stock > 0))?.code ?? data.colors[0]?.code);
  const [color, setColor] = useState<string | undefined>(initialColor);
  const [size, setSize] = useState<string | undefined>(data.sizes.find((s) => s.code === sp.get("size"))?.code ?? (data.sizes.length === 1 ? data.sizes[0].code : undefined));
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [needSize, setNeedSize] = useState(false);
  const [active, setActive] = useState(0);

  useEffect(() => {
    track("ViewContent", { items: [{ id: data.sku, name: data.name, price: data.price }] });
  }, [data.sku, data.name, data.price]);

  // Written on user choice only (not on mount), so the server HTML and hydration see the same URL.
  function syncUrl(nextColor: string | undefined, nextSize: string | undefined) {
    const q = new URLSearchParams(sp.toString());
    if (nextColor) q.set("color", nextColor);
    if (nextSize) q.set("size", nextSize);
    else q.delete("size");
    router.replace(`${pathname}?${q}`, { scroll: false });
  }

  const variant = data.variants.find((v) => v.color === color && v.size === size);
  const colorObj = data.colors.find((c) => c.code === color);
  const images = useMemo(() => {
    const forColor = data.images.filter((i) => i.colorId && i.colorId === colorObj?.id);
    const general = data.images.filter((i) => !i.colorId);
    const list = forColor.length ? [...forColor, ...general] : data.images;
    return list.length ? list : [];
  }, [data.images, colorObj]);
  // Reset the gallery to the first photo when the colour changes (state adjusted during render, no effect needed).
  const [galleryColor, setGalleryColor] = useState(color);
  if (galleryColor !== color) {
    setGalleryColor(color);
    setActive(0);
  }

  const stockFor = (sizeCode: string) => data.variants.find((v) => v.color === color && v.size === sizeCode)?.stock ?? -1;
  const price = variant?.price ?? data.price;
  const off = discountPercent(price, data.compareAtPrice);
  const maxQty = Math.min(variant?.stock ?? 1, 10);

  async function add() {
    if (!variant || !size) {
      setNeedSize(true);
      return;
    }
    setBusy(true);
    const r = await apiFetch<CartView>(`/api/cart?locale=${locale}`, { method: "POST", body: JSON.stringify({ variantId: variant.id, quantity: qty }) });
    setBusy(false);
    if (!r.ok) {
      const avail = (r.data as { details?: { available?: number } }).details?.available;
      toast(r.data.error === "OUT_OF_STOCK" && avail ? fmt(dict.common.onlyLeft, { n: avail }) : errorText(dict, r.data.error), "error");
      return;
    }
    setCart(r.data);
    setCartOpen(true);
    track("AddToCart", { items: [{ id: variant.sku, name: data.name, price, quantity: qty, variant: `${color}/${size}` }] });
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1.35fr_1fr] lg:gap-14">
      {/* Gallery: swipe on mobile, grid on desktop */}
      <div>
        <div className="relative -mx-4 sm:mx-0">
          <div
            className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] lg:grid lg:grid-cols-2 lg:gap-2 lg:overflow-visible"
            onScroll={(e) => {
              const el = e.currentTarget;
              setActive(Math.round(el.scrollLeft / el.clientWidth));
            }}
          >
            {(images.length ? images : [null]).map((img, i) => (
              <div key={img?.id ?? "ph"} className={`relative aspect-[3/4] w-full shrink-0 snap-center bg-milk ${i === 0 && images.length % 2 === 1 ? "lg:col-span-2 lg:aspect-[4/5]" : ""}`}>
                {img ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={img.src}
                    srcSet={img.srcSet}
                    sizes="(min-width:1024px) 40vw, 100vw"
                    alt={img.alt}
                    loading={i === 0 ? "eager" : "lazy"}
                    fetchPriority={i === 0 ? "high" : "auto"}
                    className="absolute inset-0 size-full object-cover"
                    style={img.blur ? { backgroundImage: `url(${img.blur})`, backgroundSize: "cover" } : undefined}
                  />
                ) : (
                  <div className="grid size-full place-items-center font-display text-4xl tracking-[0.3em] text-sand-dark/70">N·O</div>
                )}
              </div>
            ))}
          </div>
          {images.length > 1 && (
            <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5 lg:hidden">
              {images.map((img, i) => (
                <span key={img.id} className={`h-[3px] w-6 ${i === active ? "bg-ink" : "bg-ink/25"}`} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Buy box */}
      <div className="lg:sticky lg:top-24 lg:self-start">
        <p className="eyebrow">{data.categoryName}</p>
        <div className="mt-2 flex items-start justify-between gap-4">
          <h1 className="font-display text-3xl font-light leading-tight sm:text-4xl">{data.name}</h1>
          <WishlistButton productId={data.id} name={data.name} price={data.price} className="shrink-0 border border-line" />
        </div>
        <p className="mt-4 flex items-baseline gap-3 text-xl">
          <span className={off ? "text-sale" : ""}>{formatMoney(price, locale)}</span>
          {data.compareAtPrice && (
            <>
              <s className="text-base text-muted" aria-label={dict.product.oldPrice}>{formatMoney(data.compareAtPrice, locale)}</s>
              <span className="badge bg-sale text-white">−{off}%</span>
            </>
          )}
        </p>
        <p className="mt-1 text-[12px] text-muted">{dict.common.sku}: {variant?.sku ?? data.sku}</p>

        {data.colors.length > 0 && (
          <fieldset className="mt-8">
            <legend className="label">{dict.common.color}: <span className="normal-case tracking-normal text-ink">{colorObj?.name ?? dict.common.selectColor}</span></legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {data.colors.map((c) => {
                const anyStock = data.variants.some((v) => v.color === c.code && v.stock > 0);
                return (
                  <button
                    key={c.code}
                    type="button"
                    aria-pressed={c.code === color}
                    aria-label={c.name}
                    title={c.name}
                    onClick={() => {
                      setColor(c.code);
                      syncUrl(c.code, size);
                      setQty(1);
                    }}
                    className={`relative size-11 rounded-full border p-1 transition ${c.code === color ? "border-ink" : "border-line hover:border-ink-soft"} ${anyStock ? "" : "opacity-40"}`}
                  >
                    <span className="block size-full rounded-full border border-black/5" style={{ background: c.hex }} />
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}

        <fieldset className="mt-7">
          <legend className="label">{dict.common.size}</legend>
          <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-5">
            {data.sizes.map((s) => {
              const st = stockFor(s.code);
              const disabled = st <= 0;
              return (
                <button
                  key={s.code}
                  type="button"
                  className="chip"
                  aria-pressed={s.code === size}
                  aria-disabled={disabled}
                  title={disabled ? dict.common.outOfStock : undefined}
                  onClick={() => {
                    setSize(s.code);
                    syncUrl(color, s.code);
                    setNeedSize(false);
                    setQty(1);
                  }}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
          {needSize && <p className="field-error" role="alert">{dict.product.chooseVariant}</p>}
          {variant && variant.stock > 0 && variant.stock <= 3 && <p className="mt-2 text-[13px] text-warn">{fmt(dict.common.onlyLeft, { n: variant.stock })}</p>}
        </fieldset>

        {variant && variant.stock <= 0 ? (
          <div className="mt-8 space-y-3">
            <p className="text-sm text-sale">{dict.common.outOfStock}</p>
            <StockAlert variantId={variant.id} />
          </div>
        ) : (
          <div className="mt-8 flex gap-3">
            <Quantity value={qty} max={maxQty} onChange={setQty} label={dict.common.quantity} disabled={!variant} />
            <button type="button" className="btn-primary h-10 min-h-10 flex-1" onClick={add} disabled={busy} data-testid="add-to-cart">
              {busy ? dict.common.loading : dict.common.addToCart}
            </button>
          </div>
        )}

        <p className="mt-4 text-[13px] leading-relaxed text-muted">{dict.product.deliveryInfo}</p>
        <a href={`https://t.me/${data.telegram}`} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-2 text-[13px] underline-offset-4 hover:underline">
          <IconTelegram className="size-4" /> {dict.product.sizeHelp}
        </a>

        {data.description && (
          <details className="group mt-8 border-t border-line" open>
            <summary className="flex cursor-pointer list-none items-center justify-between py-4 text-[12px] font-medium uppercase tracking-[0.16em]">
              {dict.common.description}
              <span className="transition group-open:rotate-45">+</span>
            </summary>
            <div className="whitespace-pre-line pb-6 text-[15px] leading-relaxed text-ink-soft">{data.description}</div>
          </details>
        )}
        <details className="group border-y border-line">
          <summary className="flex cursor-pointer list-none items-center justify-between py-4 text-[12px] font-medium uppercase tracking-[0.16em]">
            {dict.common.delivery}
            <span className="transition group-open:rotate-45">+</span>
          </summary>
          <p className="pb-6 text-[15px] leading-relaxed text-ink-soft">{dict.home.deliveryText}</p>
        </details>
      </div>

      {/* Sticky mobile add-to-cart */}
      {(!variant || variant.stock > 0) && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-ivory/95 p-3 backdrop-blur lg:hidden">
          <button type="button" className="btn-primary w-full" onClick={add} disabled={busy}>
            {dict.common.addToCart} · {formatMoney(price * qty, locale)}
          </button>
        </div>
      )}
    </div>
  );
}

function StockAlert({ variantId }: { variantId: string }) {
  const { dict, locale, toast } = useStore();
  const [contact, setContact] = useState("");
  const [done, setDone] = useState(false);
  if (done) return <p className="text-sm text-ok">{dict.common.notifyDone}</p>;
  return (
    <form
      className="flex"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await apiFetch("/api/stock-alert", { method: "POST", body: JSON.stringify({ variantId, contact, locale }) });
        if (r.ok) setDone(true);
        else toast(errorText(dict, r.data.error), "error");
      }}
    >
      <input className="field" required minLength={3} value={contact} onChange={(e) => setContact(e.target.value)} placeholder={dict.common.contactPlaceholder} aria-label={dict.common.contactPlaceholder} />
      <button className="btn-outline shrink-0 border-l-0">{dict.common.notifyMe}</button>
    </form>
  );
}
