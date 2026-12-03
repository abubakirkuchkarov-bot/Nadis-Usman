"use client";

import { useState } from "react";
import { UPLOAD_ERR } from "./upload-client";
import { useT } from "./lang";

/** URL input with an "upload" button: the image goes through the same validation/WebP pipeline as product photos. */
export function ImageUrlField({ name, label, defaultValue, folder }: { name: string; label: string; defaultValue?: string | null; folder: string }) {
  const t = useT();
  const [url, setUrl] = useState(defaultValue ?? "");
  const [state, setState] = useState<{ ok: boolean; text: string } | null>(null);
  async function upload(f: File) {
    setState({ ok: true, text: t("Загрузка…") });
    const fd = new FormData();
    fd.append("file", f);
    fd.append("folder", folder);
    const res = await fetch("/api/admin/media", { method: "POST", body: fd });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return setState({ ok: false, text: `${t("Ошибка")}: ${t(UPLOAD_ERR[data.error] ?? data.error ?? String(res.status))}` });
    setUrl(data.url);
    setState({ ok: true, text: t("Готово ({w}×{h})", { w: data.width, h: data.height }) });
  }
  return (
    <div>
      <span className="a-label">{label}</span>
      <div className="flex gap-2">
        <input name={name} value={url} onChange={(e) => setUrl(e.target.value)} className="a-input" placeholder={t("/media/... или https://...")} />
        <label className="a-btn-ghost cursor-pointer whitespace-nowrap">
          {t("Загрузить")}
          <input type="file" accept=".jpg,.jpeg,.png,.webp,.heic,.heif,.avif,image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
        </label>
      </div>
      {state && <p className={`mt-1.5 text-xs ${state.ok ? "text-muted" : "text-sale"}`}>{state.text}</p>}
      {url && <img src={url} alt="" className="mt-3 h-24 border border-line object-cover" />}
    </div>
  );
}
