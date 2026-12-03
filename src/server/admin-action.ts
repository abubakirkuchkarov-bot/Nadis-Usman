import "server-only";
import { z, ZodError, type ZodType } from "zod";
import { requireStaff, clientIp, type StaffContext } from "./auth/staff";
import type { Permission } from "./permissions";
import { ForbiddenError } from "./permissions";
import { AppError } from "./errors";
import { audit } from "./audit";
import { ImageError } from "./media/process";
import { getAdminT } from "./admin-lang";
import { tk, type T } from "@/lib/admin-i18n";

export type ActionResult = { ok: true; message?: string; redirect?: string; data?: unknown } | { ok: false; error: string; fields?: Record<string, string> } | undefined;

const ERROR_TEXT: Record<string, string> = {
  UNAUTHORIZED: tk("Сессия истекла — войдите снова."),
  FORBIDDEN: tk("Недостаточно прав для этого действия."),
  OUT_OF_STOCK: tk("Недостаточно товара на складе."),
  STATUS_TRANSITION_NOT_ALLOWED: tk("Такой переход статуса не разрешён."),
  STATUS_UNCHANGED: tk("Статус уже установлен."),
  PAYMENT_DETAILS_REQUIRED: tk("Укажите способ оплаты и фактически полученную сумму."),
  INVALID_QUANTITY: tk("Неверное количество."),
  DUPLICATE: tk("Такое значение уже существует (артикул, slug или код должен быть уникальным)."),
  IN_USE: tk("Нельзя удалить: запись используется в товарах или заказах."),
};

export function errorMessage(code: string) {
  return ERROR_TEXT[code] ?? code;
}

/** Converts FormData into a plain object; checkboxes become booleans, repeated keys arrays. */
export function formToObject(fd: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of fd.entries()) {
    if (k.startsWith("$ACTION")) continue;
    if (k.endsWith("[]")) {
      const key = k.slice(0, -2);
      (out[key] = (out[key] as unknown[]) ?? []).push(v);
    } else out[k] = v;
  }
  return out;
}

/**
 * Wraps an admin server action: permission check on the server (never trusting
 * the UI), zod validation, consistent error mapping and an audit-log entry.
 */
export function adminAction<S extends ZodType>(
  permission: Permission,
  schema: S,
  handler: (input: z.output<S>, staff: StaffContext, t: T) => Promise<ActionResult | void>,
  auditInfo?: { action: string; entity: string },
) {
  return async (_prev: ActionResult, fd: FormData): Promise<ActionResult> => {
    const t = await getAdminT();
    try {
      const staff = await requireStaff(permission);
      const input = schema.parse(formToObject(fd));
      const res = await handler(input, staff, t);
      if (auditInfo) {
        const entityId = (input as Record<string, unknown>)?.id;
        await audit({ staffId: staff.id, action: auditInfo.action, entity: auditInfo.entity, entityId: typeof entityId === "string" ? entityId : null, data: redact(input), ip: await clientIp() });
      }
      return translateResult(res ?? { ok: true, message: tk("Сохранено") }, t);
    } catch (e) {
      return translateResult(toResult(e), t);
    }
  };
}

/**
 * Messages are written in Russian (the translation key) and translated here for the
 * signed-in person's interface language. Multi-line messages are translated line by line.
 */
export function translateResult(r: ActionResult, t: T): ActionResult {
  if (!r) return r;
  const tr = (s: string) => s.split("\n").map((line) => t(line)).join("\n");
  if (r.ok) return r.message ? { ...r, message: tr(r.message) } : r;
  return { ...r, error: tr(r.error), fields: r.fields ? Object.fromEntries(Object.entries(r.fields).map(([k, v]) => [k, t(v)])) : undefined };
}

export function toResult(e: unknown): ActionResult {
  if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
  if (e instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const i of e.issues) fields[i.path.join(".")] = i.message;
    return { ok: false, error: `${tk("Проверьте поля:")}\n${Object.keys(fields).join(", ")}`, fields };
  }
  if (e instanceof ForbiddenError) return { ok: false, error: errorMessage("FORBIDDEN") };
  if (e instanceof AppError) {
    // The SKU goes on its own line so the message itself stays a translatable phrase.
    const extra = e.details?.sku ? `\n${e.details.sku}` : "";
    return { ok: false, error: errorMessage(e.code) + extra };
  }
  if (e instanceof ImageError) return { ok: false, error: e.code };
  const code = (e as { code?: string })?.code;
  if (code === "P2002") return { ok: false, error: errorMessage("DUPLICATE") };
  if (code === "P2003" || code === "P2014") return { ok: false, error: errorMessage("IN_USE") };
  console.error("[admin action]", e);
  return { ok: false, error: tk("Ошибка сервера. Попробуйте ещё раз.") };
}

function redact(input: unknown) {
  if (!input || typeof input !== "object") return input;
  const copy = { ...(input as Record<string, unknown>) };
  for (const k of Object.keys(copy)) if (/password/i.test(k)) copy[k] = "***";
  return copy;
}

// Common zod helpers for FormData values
export const zf = {
  str: (max = 200) => z.string().trim().max(max).default(""),
  req: (max = 200) => z.string().trim().min(1, tk("Обязательное поле")).max(max),
  int: (min = 0) => z.coerce.number().int().min(min),
  optInt: () =>
    z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().int().min(0).nullable()),
  bool: () => z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
  // datetime-local inputs carry no timezone: they are entered in store time (Asia/Tashkent, UTC+5).
  date: () =>
    z.preprocess((v) => {
      if (v === "" || v == null) return null;
      const s = String(v);
      return new Date(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(s) ? `${s}+05:00` : s);
    }, z.date().nullable()),
  ids: () => z.preprocess((v) => (Array.isArray(v) ? v : v ? [v] : []), z.array(z.string())),
};
