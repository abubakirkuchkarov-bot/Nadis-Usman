/** Shared browser helpers for admin uploads (product gallery and photo studio). */
import { tk } from "@/lib/admin-i18n";

/** Messages are translation keys: show them through useT(). */

export const UPLOAD_ERR: Record<string, string> = {
  UNSUPPORTED_TYPE: tk("Неподдерживаемый формат (нужны JPG, PNG, WEBP, HEIC, AVIF)"),
  FILE_TOO_LARGE: tk("Файл слишком большой"),
  CORRUPT_IMAGE: tk("Файл повреждён"),
  IMAGE_TOO_SMALL: tk("Изображение меньше 200 px"),
  PROCESSING_FAILED: tk("Ошибка обработки"),
  FORBIDDEN: tk("Недостаточно прав"),
  UNAUTHORIZED: tk("Сессия истекла"),
  ITEM_ALREADY_PLACED: tk("Фото уже расставлено (обновите страницу)"),
  ITEM_BROKEN: tk("Среди выбранных есть повреждённый файл"),
  COLOR_NOT_IN_PRODUCT: tk("У товара нет такого цвета"),
  PRODUCT_NOT_FOUND: tk("Товар не найден"),
};

export async function json(url: string, method: string, body?: unknown) {
  const res = await fetch(url, { method, headers: body ? { "content-type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(UPLOAD_ERR[data.error] ?? data.error ?? `HTTP ${res.status}`);
  return data;
}

/** Uploads one photo to a product: straight to S3 when it is configured, otherwise through the server. Returns the image id. */
export async function uploadProductPhoto(productId: string, file: File, colorId: string | null, onProgress: (p: number) => void): Promise<string> {
  const pre = await json(`/api/admin/products/${productId}/images/presign`, "POST", { name: file.name, type: file.type, size: file.size });
  if (pre.mode === "s3") {
    await xhr("PUT", pre.url, file, onProgress, { "content-type": pre.contentType });
    return (await json(`/api/admin/products/${productId}/images/complete`, "POST", { key: pre.key, name: file.name, colorId })).id;
  }
  const fd = new FormData();
  fd.append("file", file);
  if (colorId) fd.append("colorId", colorId);
  return ((await xhr("POST", `/api/admin/products/${productId}/images`, fd, onProgress)) as { id: string }).id;
}

export function xhr(method: string, url: string, body: XMLHttpRequestBodyInit, onProgress: (p: number) => void, headers: Record<string, string> = {}) {
  return new Promise<unknown>((resolve, reject) => {
    const r = new XMLHttpRequest();
    r.open(method, url);
    for (const [k, v] of Object.entries(headers)) r.setRequestHeader(k, v);
    r.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    r.onload = () => {
      let data: { error?: string } = {};
      try {
        data = JSON.parse(r.responseText || "{}");
      } catch {}
      if (r.status >= 200 && r.status < 300) resolve(data);
      else reject(new Error(UPLOAD_ERR[data.error ?? ""] ?? data.error ?? `HTTP ${r.status}`));
    };
    r.onerror = () => reject(new Error(tk("Сеть недоступна")));
    r.send(body);
  });
}
