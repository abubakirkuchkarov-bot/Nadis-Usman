"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AdminImage } from "@/server/media/admin-images";
import { UPLOAD_ERR, json, xhr } from "./upload-client";
import { useT } from "./lang";

type Upload = { key: string; name: string; progress: number; error?: string };
type Color = { id: string; name: string; hex: string };

const ERR = UPLOAD_ERR;

export function ImageManager({ productId, colors, maxMb, canEdit }: { productId: string; colors: Color[]; maxMb: number; canEdit: boolean }) {
  const t = useT();
  const [images, setImages] = useState<AdminImage[]>([]);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [drag, setDrag] = useState(false);
  const [colorForNew, setColorForNew] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const replaceTarget = useRef<string | null>(null);

  const load = useCallback(async () => {
    const d = await json(`/api/admin/products/${productId}/images`, "GET");
    setImages(d.images);
    return d.images as AdminImage[];
  }, [productId]);

  useEffect(() => {
    let alive = true;
    json(`/api/admin/products/${productId}/images`, "GET")
      .then((d) => alive && setImages(d.images))
      .catch((e) => alive && setMsg(e.message));
    return () => {
      alive = false;
    };
  }, [productId]);

  // Poll while something is still being processed.
  useEffect(() => {
    if (!images.some((i) => i.status === "PROCESSING")) return;
    const timer = setTimeout(() => load().catch(() => {}), 1500);
    return () => clearTimeout(timer);
  }, [images, load]);

  const setUp = (key: string, patch: Partial<Upload>) => setUploads((u) => u.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  async function uploadOne(file: File, colorId: string | null) {
    const key = `${file.name}-${file.size}-${Math.random()}`;
    setUploads((u) => [...u, { key, name: file.name, progress: 0 }]);
    try {
      if (file.size > maxMb * 1024 * 1024) throw new Error(t("Файл слишком большой (макс. {n} МБ)", { n: maxMb }));
      const pre = await json(`/api/admin/products/${productId}/images/presign`, "POST", { name: file.name, type: file.type, size: file.size });
      let res: { id: string };
      if (pre.mode === "s3") {
        await xhr("PUT", pre.url, file, (p) => setUp(key, { progress: Math.min(95, p) }), { "content-type": pre.contentType });
        res = await json(`/api/admin/products/${productId}/images/complete`, "POST", { key: pre.key, name: file.name, colorId });
      } else {
        const fd = new FormData();
        fd.append("file", file);
        if (colorId) fd.append("colorId", colorId);
        res = (await xhr("POST", `/api/admin/products/${productId}/images`, fd, (p) => setUp(key, { progress: Math.min(95, p) }))) as { id: string };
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
    const replacing = replaceTarget.current;
    replaceTarget.current = null;
    const files = Array.from(list).slice(0, replacing ? 1 : 50);
    if (!files.length) return;
    setMsg(null);
    const old = replacing ? images.find((i) => i.id === replacing) : null;
    // Upload sequentially in small parallel batches to keep memory and server load reasonable.
    const queue = [...files];
    const workers = Array.from({ length: Math.min(3, queue.length) }, async () => {
      while (queue.length) {
        const f = queue.shift()!;
        const newId = await uploadOne(f, old ? old.colorId : colorForNew || null);
        if (newId && old) {
          await json(`/api/admin/images/${old.id}`, "DELETE").catch(() => {});
          if (old.isPrimary) await json(`/api/admin/images/${newId}`, "PATCH", { isPrimary: true }).catch(() => {});
        }
        await load().catch(() => {});
      }
    });
    await Promise.all(workers);
  }

  async function patch(id: string, body: Record<string, unknown>) {
    try {
      await json(`/api/admin/images/${id}`, "PATCH", body);
      await load();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function remove(id: string) {
    if (!confirm(t("Удалить фото? Оригинал и все размеры будут удалены."))) return;
    try {
      await json(`/api/admin/images/${id}`, "DELETE");
      await load();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function saveOrder(next: AdminImage[]) {
    setImages(next);
    try {
      await json(`/api/admin/products/${productId}/images/order`, "POST", { ids: next.map((i) => i.id) });
    } catch (e) {
      setMsg((e as Error).message);
      load();
    }
  }

  function move(id: string, dir: -1 | 1) {
    const idx = images.findIndex((i) => i.id === id);
    const j = idx + dir;
    if (idx < 0 || j < 0 || j >= images.length) return;
    const next = [...images];
    [next[idx], next[j]] = [next[j], next[idx]];
    saveOrder(next);
  }

  function dropOn(targetId: string) {
    if (!dragId || dragId === targetId) return;
    const next = images.filter((i) => i.id !== dragId);
    const at = next.findIndex((i) => i.id === targetId);
    next.splice(at, 0, images.find((i) => i.id === dragId)!);
    setDragId(null);
    saveOrder(next);
  }

  return (
    <div>
      {canEdit && (
        <>
          <div className="mb-3 flex flex-wrap items-end gap-3">
            <label className="block">
              <span className="a-label">{t("Цвет для новых фото")}</span>
              <select value={colorForNew} onChange={(e) => setColorForNew(e.target.value)} className="a-input w-56">
                <option value="">{t("Все цвета")}</option>
                {colors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          </div>
          <div
            onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDrag(true); } }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { if (!e.dataTransfer.files.length) return; e.preventDefault(); setDrag(false); handleFiles(e.dataTransfer.files); }}
            className={`grid place-items-center border border-dashed p-10 text-center transition ${drag ? "border-ink bg-ivory" : "border-line"}`}
          >
            <p className="font-display text-[19px]">{t("Перетащите фото сюда (можно сразу несколько)")}</p>
            <p className="mt-2 text-xs text-muted">{t("JPG, PNG, WEBP, HEIC (iPhone), AVIF · до {n} МБ · оригинал сохраняется, на сайт идут сжатые WebP", { n: maxMb })}</p>
            <button type="button" className="a-btn-ghost mt-4" onClick={() => { replaceTarget.current = null; input.current?.click(); }}>{t("Выбрать файлы")}</button>
            <input
              ref={input}
              type="file"
              multiple
              accept=".jpg,.jpeg,.png,.webp,.heic,.heif,.avif,.tif,.tiff,.gif,image/*"
              className="hidden"
              onChange={(e) => { if (e.target.files) handleFiles(e.target.files); e.target.value = ""; }}
            />
          </div>
        </>
      )}

      {uploads.length > 0 && (
        <ul className="mt-3 space-y-2">
          {uploads.map((u) => (
            <li key={u.key} className="text-sm">
              <div className="flex justify-between gap-3"><span className="truncate">{u.name}</span><span className={u.error ? "text-sale" : "text-muted"}>{u.error ? t(u.error) : `${u.progress}%`}</span></div>
              {!u.error && <div className="mt-1 h-px bg-line"><div className="h-full bg-ink transition-all" style={{ width: `${u.progress}%` }} /></div>}
              {u.error && <button type="button" className="text-xs underline" onClick={() => setUploads((x) => x.filter((y) => y.key !== u.key))}>{t("Скрыть")}</button>}
            </li>
          ))}
        </ul>
      )}
      {msg && <p className="mt-3 text-sm text-sale" role="alert">{t(msg)}</p>}

      {images.length === 0 ? (
        <p className="mt-4 text-sm text-muted">{t("Фото пока нет. Без фото товар показывается с заглушкой.")}</p>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
          {images.map((img, n) => (
            <li
              key={img.id}
              draggable={canEdit}
              onDragStart={() => setDragId(img.id)}
              onDragOver={(e) => { if (dragId) e.preventDefault(); }}
              onDrop={(e) => { if (dragId) { e.preventDefault(); dropOn(img.id); } }}
              className={`border bg-paper p-2 ${img.isPrimary ? "border-ink" : "border-line"} ${dragId === img.id ? "opacity-50" : ""}`}
            >
              <div className="relative aspect-[3/4] overflow-hidden bg-milk">
                {img.thumb ? (
                  <img src={img.thumb} alt={img.altRu} className="size-full object-cover" />
                ) : (
                  <div className="grid size-full place-items-center p-2 text-center text-xs text-muted">
                    {img.status === "PROCESSING" ? t("Обработка…") : t(ERR[img.error ?? ""] ?? img.error ?? "Ошибка")}
                  </div>
                )}
                {img.isPrimary && <span className="absolute left-1 top-1 bg-ink px-1.5 py-0.5 text-[9.5px] uppercase tracking-[0.14em] text-ivory">{t("Главное")}</span>}
                <span className="absolute right-1 top-1 bg-paper/90 px-1.5 text-[10px]">{n + 1}</span>
              </div>
              <p className="mt-1 truncate text-[11px] text-muted" title={img.originalName}>
                {img.originalName} · {(img.sizeBytes / 1024 / 1024).toFixed(1)} {t("МБ")}{img.width ? ` · ${img.width}×${img.height}` : ""}
              </p>
              {canEdit && (
                <div className="mt-2 space-y-2">
                  <select value={img.colorId ?? ""} onChange={(e) => patch(img.id, { colorId: e.target.value || null })} className="a-input py-1 text-xs" aria-label={t("Цвет фото")}>
                    <option value="">{t("Все цвета")}</option>
                    {colors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <input
                    defaultValue={img.altRu}
                    placeholder={t("Alt-текст (RU)")}
                    className="a-input py-1 text-xs"
                    onBlur={(e) => e.target.value !== img.altRu && patch(img.id, { altRu: e.target.value })}
                  />
                  <div className="flex flex-wrap gap-1 text-xs">
                    {!img.isPrimary && img.status === "READY" && <button type="button" className="a-btn-ghost px-2 py-1 text-xs" onClick={() => patch(img.id, { isPrimary: true })}>{t("Сделать главным")}</button>}
                    <button type="button" className="a-btn-ghost px-2 py-1 text-xs" onClick={() => move(img.id, -1)} disabled={n === 0} aria-label={t("Левее")}>←</button>
                    <button type="button" className="a-btn-ghost px-2 py-1 text-xs" onClick={() => move(img.id, 1)} disabled={n === images.length - 1} aria-label={t("Правее")}>→</button>
                    <button type="button" className="a-btn-ghost px-2 py-1 text-xs" onClick={() => { replaceTarget.current = img.id; input.current?.click(); }}>{t("Заменить")}</button>
                    {img.status === "FAILED" && <button type="button" className="a-btn-ghost px-2 py-1 text-xs" onClick={() => patch(img.id, { retry: true })}>{t("Повторить")}</button>}
                    <button type="button" className="a-btn-danger px-2 py-1 text-xs" onClick={() => remove(img.id)}>{t("Удалить")}</button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
