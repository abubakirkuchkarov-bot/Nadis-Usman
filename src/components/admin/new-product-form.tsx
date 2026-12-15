"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ActionResult } from "@/server/admin-action";
import { uploadProductPhoto } from "./upload-client";
import { useT } from "./lang";

type Action = (prev: ActionResult, fd: FormData) => Promise<ActionResult>;
type Photo = { key: string; file: File; url: string; preview: boolean };

/**
 * "New product" form with photos. The photos wait in the browser until the product exists,
 * then they are uploaded one by one (so their order is kept) and the product page opens.
 * Submitted by hand instead of <form action>: React would clear every field when the server returns an error.
 */
export function NewProductForm({ action, maxMb, nextSku, children }: { action: Action; maxMb: number; nextSku: Record<string, string>; children: React.ReactNode }) {
  const t = useT();
  const router = useRouter();
  const [state, dispatch, pending] = useActionState(action, undefined);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [tooBig, setTooBig] = useState<string[]>([]);
  const [uploading, setUploading] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const photosRef = useRef<Photo[]>([]);
  const started = useRef(false);
  const autoSku = useRef("");

  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);
  useEffect(() => () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.url)), []);

  useEffect(() => {
    if (!state?.ok || !state.redirect || started.current) return;
    started.current = true;
    const target = state.redirect;
    const id = target.split("?")[0].split("/").pop()!;
    (async () => {
      let failed = 0;
      for (const [n, p] of photosRef.current.entries()) {
        setUploading(n + 1);
        await uploadProductPhoto(id, p.file, null, () => {}).catch(() => failed++);
      }
      router.push(failed ? `${target}&photosFailed=${failed}` : target);
    })();
  }, [state, router]);

  function add(list: FileList) {
    const files = Array.from(list);
    const fits = files.filter((f) => f.size <= maxMb * 1024 * 1024);
    setTooBig(files.filter((f) => !fits.includes(f)).map((f) => f.name));
    setPhotos((old) => [...old, ...fits.map((file) => ({ key: `${file.name}-${file.size}-${Math.random()}`, file, url: URL.createObjectURL(file), preview: true }))].slice(0, 50));
  }

  function remove(p: Photo) {
    URL.revokeObjectURL(p.url);
    setPhotos((old) => old.filter((x) => x.key !== p.key));
  }

  const busy = pending || Boolean(state?.ok);

  return (
    <form
      className="a-card"
      onChange={(e) => {
        // Choosing a category fills in its next SKU, unless the SKU was typed by hand.
        const el = e.target as unknown as HTMLSelectElement;
        if (el.name !== "categoryId") return;
        const sku = el.form?.elements.namedItem("sku") as HTMLInputElement | null;
        if (!sku || (sku.value && sku.value !== autoSku.current)) return;
        autoSku.current = nextSku[el.value] ?? "";
        sku.value = autoSku.current;
      }}
      onSubmit={(e) => {
        e.preventDefault();
        if (busy) return;
        const fd = new FormData(e.currentTarget);
        startTransition(() => dispatch(fd));
      }}
    >
      <div className="mb-8">
        <h3 className="a-label mb-3 border-b border-line pb-2">{t("Фото")}</h3>
        <div className="border border-dashed border-line p-6 text-center">
          <button type="button" className="a-btn" disabled={busy} onClick={() => input.current?.click()}>+ {t("Добавить фото")}</button>
          <p className="a-hint mx-auto mt-3 max-w-md">{t("Нажмите и выберите фото с телефона или компьютера. Можно сразу несколько. Первое фото будет главным.")}</p>
          <input
            ref={input}
            type="file"
            multiple
            accept=".jpg,.jpeg,.png,.webp,.heic,.heif,.avif,.tif,.tiff,.gif,image/*"
            className="hidden"
            aria-label={t("Добавить фото")}
            onChange={(e) => {
              if (e.target.files) add(e.target.files);
              e.target.value = "";
            }}
          />
        </div>
        {tooBig.length > 0 && <p className="mt-3 text-sm text-sale" role="alert">{t("Файл слишком большой (макс. {n} МБ)", { n: maxMb })}: {tooBig.join(", ")}</p>}
        {photos.length > 0 && (
          <ul className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-5 xl:grid-cols-8">
            {photos.map((p, n) => (
              <li key={p.key} className="relative aspect-[3/4] overflow-hidden border border-line bg-milk">
                {p.preview ? (
                   
                  <img src={p.url} alt="" className="size-full object-cover" onError={() => setPhotos((old) => old.map((x) => (x.key === p.key ? { ...x, preview: false } : x)))} />
                ) : (
                  <span className="grid size-full place-items-center break-all p-2 text-center text-[11px] text-muted">{p.file.name}</span>
                )}
                {n === 0 && <span className="absolute left-1 top-1 bg-ink px-1.5 py-0.5 text-[9.5px] uppercase tracking-[0.14em] text-ivory">{t("Главное")}</span>}
                {!busy && (
                  <button type="button" onClick={() => remove(p)} aria-label={t("Убрать фото {name}", { name: p.file.name })} className="absolute right-0 top-0 grid size-9 place-items-center bg-paper/90 text-lg leading-none">×</button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {children}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button className="a-btn" disabled={busy}>{busy ? "…" : t("Создать товар")}</button>
        {busy && <span className="text-[13px] text-muted" role="status">{uploading ? t("Загружаем фото {i} из {n}… Не закрывайте страницу.", { i: uploading, n: photos.length }) : t("Создаём товар…")}</span>}
        {state && !state.ok && !pending && <span className="whitespace-pre-line text-[13px] text-sale" role="alert">{state.error}</span>}
      </div>
    </form>
  );
}
