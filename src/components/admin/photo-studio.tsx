"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { UPLOAD_ERR, json, xhr } from "./upload-client";
import { useT } from "./lang";

type Item = { id: string; name: string; status: "PROCESSING" | "READY" | "FAILED"; error: string | null; preview: string | null; sizeBytes: number };
type Suggestion = { itemId: string; productId: string; colorId: string | null; reason: string; source: string };
type Product = { id: string; sku: string; name: string; colors: { id: string; code: string; name?: string }[] };
type Upload = { key: string; name: string; progress: number; error?: string };
type Notice = { kind: "ok" | "err"; text: string; productId?: string };

export function PhotoStudio({ maxMb, initial }: { maxMb: number; initial: { items: Item[]; suggestions: Suggestion[]; products: Product[] } }) {
  const t = useT();
  const [items, setItems] = useState<Item[]>(initial.items);
  const [suggestions, setSuggestions] = useState<Suggestion[]>(initial.suggestions);
  const [products, setProducts] = useState<Product[]>(initial.products);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [lastClicked, setLastClicked] = useState<string | null>(null);
  const [auto, setAuto] = useState(true);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [productText, setProductText] = useState("");
  const [colorId, setColorId] = useState("");
  const [makePrimary, setMakePrimary] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const d = await json("/api/admin/photos", "GET");
    setItems(d.items);
    setSuggestions(d.suggestions);
    setProducts(d.products);
    setSelected((s) => new Set([...s].filter((id) => d.items.some((i: Item) => i.id === id))));
  }, []);

  // Refresh while previews are being generated.
  useEffect(() => {
    if (!items.some((i) => i.status === "PROCESSING")) return;
    const timer = setTimeout(() => load().catch(() => {}), 1500);
    return () => clearTimeout(timer);
  }, [items, load]);

  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const suggestionFor = useMemo(() => new Map(suggestions.map((s) => [s.itemId, s])), [suggestions]);
  const label = (p: Product) => `${p.sku} — ${p.name}`;
  const product = products.find((p) => label(p) === productText || p.sku.toUpperCase() === productText.trim().toUpperCase()) ?? null;

  const setUp = (key: string, patch: Partial<Upload>) => setUploads((u) => u.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  async function uploadOne(file: File): Promise<string | null> {
    const key = `${file.name}-${file.size}-${Math.random()}`;
    setUploads((u) => [...u, { key, name: file.name, progress: 0 }]);
    try {
      if (file.size > maxMb * 1024 * 1024) throw new Error(t("Файл слишком большой (макс. {n} МБ)", { n: maxMb }));
      const pre = await json("/api/admin/photos/presign", "POST", { name: file.name, type: file.type, size: file.size });
      let res: { id: string };
      if (pre.mode === "s3") {
        await xhr("PUT", pre.url, file, (p) => setUp(key, { progress: Math.min(95, p) }), { "content-type": pre.contentType });
        res = await json("/api/admin/photos/complete", "POST", { key: pre.key, name: file.name });
      } else {
        const fd = new FormData();
        fd.append("file", file);
        res = (await xhr("POST", "/api/admin/photos", fd, (p) => setUp(key, { progress: Math.min(95, p) }))) as { id: string };
      }
      setUp(key, { progress: 100 });
      setTimeout(() => setUploads((u) => u.filter((x) => x.key !== key)), 800);
      return res.id;
    } catch (e) {
      setUp(key, { error: e instanceof Error ? e.message : String(e) });
      return null;
    }
  }

  async function handleFiles(list: FileList | File[]) {
    const files = Array.from(list).slice(0, 300);
    if (!files.length) return;
    setNotice(null);
    setBusy(true);
    const ids: string[] = [];
    const queue = [...files];
    await Promise.all(
      Array.from({ length: Math.min(3, queue.length) }, async () => {
        while (queue.length) {
          const id = await uploadOne(queue.shift()!);
          if (id) ids.push(id);
        }
      }),
    );
    try {
      if (auto && ids.length) {
        const r = await json("/api/admin/photos/auto", "POST", { ids });
        const left = ids.length - r.placed;
        setNotice({
          kind: "ok",
          text: t("Загружено: {n}. Расставлено по названиям: {placed} (товаров: {products}). Ждут ручной расстановки: {left}.", { n: ids.length, placed: r.placed, products: r.products, left }),
        });
      } else if (ids.length) {
        setNotice({ kind: "ok", text: t("Загружено: {n}. Выберите фото ниже и укажите, к какому товару они относятся.", { n: ids.length }) });
      }
      await load();
    } catch (e) {
      setNotice({ kind: "err", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  function toggle(id: string, shift: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (shift && lastClicked) {
        const a = items.findIndex((i) => i.id === lastClicked);
        const b = items.findIndex((i) => i.id === id);
        const [from, to] = a < b ? [a, b] : [b, a];
        for (const it of items.slice(from, to + 1)) if (it.status !== "FAILED") next.add(it.id);
      } else if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setLastClicked(id);
  }

  async function placeSelected() {
    if (!product) return setNotice({ kind: "err", text: t("Выберите товар из списка") });
    const ordered = items.filter((i) => selected.has(i.id));
    setBusy(true);
    try {
      const r = await json("/api/admin/photos/apply", "POST", {
        placements: ordered.map((i, n) => ({ itemId: i.id, productId: product.id, colorId: colorId || null, makePrimary: makePrimary && n === 0 })),
      });
      setNotice({ kind: "ok", text: t("Поставлено {n} фото → {sku}. Копии для сайта готовятся несколько секунд.", { n: r.placed, sku: product.sku }), productId: product.id });
      setSelected(new Set());
      setMakePrimary(false);
      await load();
    } catch (e) {
      setNotice({ kind: "err", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function autoAll() {
    setBusy(true);
    try {
      const r = await json("/api/admin/photos/auto", "POST", {});
      setNotice({ kind: "ok", text: r.placed ? t("Расставлено по названиям: {n} фото (товаров: {products}).", { n: r.placed, products: r.products }) : t("Подходящих названий не найдено.") });
      await load();
    } catch (e) {
      setNotice({ kind: "err", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function removeSelected() {
    if (!confirm(t("Удалить {n} фото из папки? Файлы будут удалены.", { n: selected.size }))) return;
    setBusy(true);
    try {
      await json("/api/admin/photos", "DELETE", { ids: [...selected] });
      setSelected(new Set());
      await load();
    } catch (e) {
      setNotice({ kind: "err", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const suggestedCount = items.filter((i) => suggestionFor.has(i.id)).length;

  return (
    <div className="space-y-6">
      <section
        className={`a-card border-dashed py-12 text-center transition ${drag ? "border-ink bg-milk" : "border-sand-dark/60"}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          handleFiles(e.dataTransfer.files);
        }}
        data-testid="photo-dropzone"
      >
        <p className="font-display text-[28px] font-light">{t("Перетащите сюда фото съёмки")}</p>
        <p className="mt-2 text-sm text-muted">{t("Можно сразу всю папку: JPG, PNG, WEBP, HEIC, AVIF, до {n} МБ каждое.", { n: maxMb })}</p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-4">
          <button type="button" className="a-btn" onClick={() => input.current?.click()} disabled={busy}>
            {t("Выбрать файлы")}
          </button>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-ink" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
            {t("Сразу расставить по названиям файлов")}
          </label>
        </div>
        <input
          ref={input}
          type="file"
          multiple
          accept=".jpg,.jpeg,.png,.webp,.heic,.heif,.avif,.tif,.tiff,.gif,image/*"
          className="hidden"
          data-testid="photo-input"
          onChange={(e) => {
            if (e.target.files) handleFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <p className="mx-auto mt-4 max-w-2xl text-xs text-muted">
          {t("Как назвать файл, чтобы он встал сам: артикул-цвет-номер, например NDS-DR-001-BLK-1.jpg. Без цвета (NDS-DR-001-2.jpg) фото попадёт в «Все цвета». Файлы с другими названиями (IMG_1234.HEIC) останутся ниже — расставите их в пару кликов.")}
        </p>
        {uploads.length > 0 && (
          <ul className="mx-auto mt-4 max-w-xl space-y-1 text-left text-xs">
            {uploads.map((u) => (
              <li key={u.key} className="flex items-center gap-2">
                <span className="w-48 truncate">{u.name}</span>
                {u.error ? (
                  <span className="text-sale">{t(u.error)}</span>
                ) : (
                  <span className="h-px flex-1 overflow-hidden bg-line">
                    <span className="block h-full bg-ink transition-all" style={{ width: `${u.progress}%` }} />
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {notice && (
        <p role="status" className={`border px-4 py-3 text-sm ${notice.kind === "ok" ? "border-line bg-milk" : "border-sale/30 bg-sale/5 text-sale"}`} data-testid="photo-notice">
          {t(notice.text)}
          {notice.productId && (
            <>
              {" "}
              <Link className="underline" href={`/admin/products/${notice.productId}`}>
                {t("Открыть товар")}
              </Link>
            </>
          )}
        </p>
      )}

      <section className="a-card">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="a-h2">{t("Ждут расстановки")} <span className="text-muted">· {items.length}</span></h2>
          <div className="flex flex-wrap gap-2">
            {suggestedCount > 0 && (
              <button type="button" className="a-btn" onClick={autoAll} disabled={busy}>
                {t("Расставить по названиям ({n})", { n: suggestedCount })}
              </button>
            )}
            {items.length > 0 && (
              <button type="button" className="a-btn-ghost" onClick={() => setSelected(selected.size ? new Set() : new Set(items.filter((i) => i.status !== "FAILED").map((i) => i.id)))}>
                {selected.size ? t("Снять выбор") : t("Выбрать все")}
              </button>
            )}
            {selected.size > 0 && (
              <button type="button" className="a-btn-danger" onClick={removeSelected} disabled={busy}>
                {t("Удалить ({n})", { n: selected.size })}
              </button>
            )}
          </div>
        </div>

        {items.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">{t("Папка пуста — все фото расставлены.")}</p>
        ) : (
          <>
            <p className="mb-3 text-xs text-muted">{t("Нажмите на фото, чтобы выбрать. Shift + клик выбирает подряд. Порядок на сайте — как здесь, слева направо.")}</p>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6" data-testid="photo-grid">
              {items.map((it) => {
                const s = suggestionFor.get(it.id);
                const sp = s ? productById.get(s.productId) : null;
                const sc = s?.colorId ? sp?.colors.find((c) => c.id === s.colorId) : null;
                const isSel = selected.has(it.id);
                return (
                  <li key={it.id}>
                    <button
                      type="button"
                      onClick={(e) => it.status !== "FAILED" && toggle(it.id, e.shiftKey)}
                      className={`block w-full overflow-hidden border text-left ${isSel ? "border-ink" : "border-transparent"} ${it.status === "FAILED" ? "cursor-not-allowed opacity-60" : ""}`}
                      aria-pressed={isSel}
                      data-testid="photo-item"
                    >
                      <div className="relative aspect-[3/4] bg-milk">
                        {it.preview ? (
                          <img src={it.preview} alt={it.name} className="size-full object-cover" />
                        ) : (
                          <span className="grid size-full place-items-center p-2 text-center text-xs text-muted">
                            {it.status === "FAILED" ? t(UPLOAD_ERR[it.error ?? ""] ?? "Ошибка") : t("Обработка…")}
                          </span>
                        )}
                        {isSel && <span className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-ink text-xs text-ivory">✓</span>}
                      </div>
                      <div className="px-1 py-1.5">
                        <p className="truncate text-xs" title={it.name}>{it.name}</p>
                        {sp && (
                          <p className="truncate text-[11px] text-muted" title={s!.reason}>
                            → {sp.sku}
                            {sc ? ` · ${sc.code}` : ""}
                          </p>
                        )}
                      </div>
                    </button>
                    {it.status === "FAILED" && (
                      <button type="button" className="mt-1 text-[11px] text-sale underline" onClick={() => json("/api/admin/photos", "DELETE", { ids: [it.id] }).then(load)}>
                        {t("Удалить")}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>

      {selected.size > 0 && (
        <section className="a-card sticky bottom-4 z-10 shadow-[0_12px_40px_-12px_rgba(21,20,19,0.25)]" data-testid="photo-assign">
          <p className="mb-4 font-display text-[19px]">{t("Куда поставить выбранные фото ({n})?", { n: selected.size })}</p>
          <div className="flex flex-wrap items-end gap-3">
            <label className="min-w-64 flex-[2_1_18rem]">
              <span className="a-label">{t("Товар (начните вводить артикул или название)")}</span>
              <input
                className="a-input"
                list="photo-products"
                value={productText}
                onChange={(e) => {
                  setProductText(e.target.value);
                  setColorId("");
                }}
                placeholder={t("NDS-DR-001 — Платье…")}
                data-testid="photo-product"
              />
              <datalist id="photo-products">
                {products.map((p) => (
                  <option key={p.id} value={label(p)} />
                ))}
              </datalist>
            </label>
            <label className="min-w-40 flex-[1_1_11rem]">
              <span className="a-label">{t("Цвет")}</span>
              <select className="a-input" value={colorId} onChange={(e) => setColorId(e.target.value)} disabled={!product} data-testid="photo-color">
                <option value="">{t("Все цвета")}</option>
                {product?.colors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code}
                    {c.name ? ` — ${c.name}` : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex h-10 items-center gap-2 whitespace-nowrap text-sm">
              <input type="checkbox" className="size-4 accent-ink" checked={makePrimary} onChange={(e) => setMakePrimary(e.target.checked)} />
              {t("Первое — главное фото")}
            </label>
            <button type="button" className="a-btn" onClick={placeSelected} disabled={busy || !product} data-testid="photo-place">
              {t("Поставить {n} фото", { n: selected.size })}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
