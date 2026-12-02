/** Shared browser helpers for admin uploads (product gallery and photo studio). */

export const UPLOAD_ERR: Record<string, string> = {
  UNSUPPORTED_TYPE: "Неподдерживаемый формат (нужны JPG, PNG, WEBP, HEIC, AVIF)",
  FILE_TOO_LARGE: "Файл слишком большой",
  CORRUPT_IMAGE: "Файл повреждён",
  IMAGE_TOO_SMALL: "Изображение меньше 200 px",
  PROCESSING_FAILED: "Ошибка обработки",
  FORBIDDEN: "Недостаточно прав",
  UNAUTHORIZED: "Сессия истекла",
  ITEM_ALREADY_PLACED: "Фото уже расставлено (обновите страницу)",
  ITEM_BROKEN: "Среди выбранных есть повреждённый файл",
  COLOR_NOT_IN_PRODUCT: "У товара нет такого цвета",
  PRODUCT_NOT_FOUND: "Товар не найден",
};

export async function json(url: string, method: string, body?: unknown) {
  const res = await fetch(url, { method, headers: body ? { "content-type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(UPLOAD_ERR[data.error] ?? data.error ?? `HTTP ${res.status}`);
  return data;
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
    r.onerror = () => reject(new Error("Сеть недоступна"));
    r.send(body);
  });
}
