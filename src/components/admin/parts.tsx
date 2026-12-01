import type { OrderStatus } from "@/generated/prisma/enums";
import { getDictionary } from "@/lib/i18n";

export function PageTitle({ title, children, subtitle }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function Field({ label, name, defaultValue, type = "text", required, placeholder, hint, className = "", step, min, textarea, rows }: {
  label: string; name: string; defaultValue?: string | number | null; type?: string; required?: boolean; placeholder?: string; hint?: string; className?: string; step?: string; min?: number; textarea?: boolean; rows?: number;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="a-label">{label}{required && " *"}</span>
      {textarea ? (
        <textarea name={name} defaultValue={defaultValue ?? ""} required={required} placeholder={placeholder} rows={rows ?? 4} className="a-textarea" />
      ) : (
        <input name={name} type={type} defaultValue={defaultValue ?? ""} required={required} placeholder={placeholder} step={step} min={min} className="a-input" />
      )}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function Check({ label, name, defaultChecked }: { label: string; name: string; defaultChecked?: boolean }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="size-4 accent-ink" />
      {label}
    </label>
  );
}

export function Select({ label, name, defaultValue, options, className = "", required }: { label: string; name: string; defaultValue?: string | null; options: { value: string; label: string }[]; className?: string; required?: boolean }) {
  return (
    <label className={`block ${className}`}>
      <span className="a-label">{label}</span>
      <select name={name} defaultValue={defaultValue ?? ""} className="a-input" required={required}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

/** Three-language inputs for one translatable field (RU / UZ / EN). */
export function I18nFields({ label, name, values, textarea, required }: { label: string; name: string; values?: { ru?: string; uz?: string; en?: string }; textarea?: boolean; required?: boolean }) {
  return (
    <fieldset className="grid gap-3 md:grid-cols-3">
      {(["Ru", "Uz", "En"] as const).map((s) => (
        <Field key={s} label={`${label} · ${s.toUpperCase()}`} name={`${name}${s}`} defaultValue={values?.[s.toLowerCase() as "ru"]} textarea={textarea} required={required && s === "Ru"} />
      ))}
    </fieldset>
  );
}

const STATUS_TONE: Record<OrderStatus, string> = {
  AWAITING_PAYMENT: "bg-amber-100 text-amber-900",
  PAYMENT_UNDER_REVIEW: "bg-sky-100 text-sky-900",
  PAYMENT_CONFIRMED: "bg-emerald-100 text-emerald-900",
  PROCESSING: "bg-indigo-100 text-indigo-900",
  PACKED: "bg-violet-100 text-violet-900",
  SHIPPED: "bg-blue-100 text-blue-900",
  DELIVERED: "bg-green-200 text-green-950",
  CANCELLED: "bg-stone-200 text-stone-700",
  REFUNDED: "bg-rose-100 text-rose-900",
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return <span className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${STATUS_TONE[status]}`}>{getDictionary("ru").status[status]}</span>;
}

export function Empty({ text }: { text: string }) {
  return <p className="rounded-lg border border-dashed border-line p-10 text-center text-sm text-muted">{text}</p>;
}

export function Pager({ page, pages, base }: { page: number; pages: number; base: string }) {
  if (pages <= 1) return null;
  const sep = base.includes("?") ? "&" : "?";
  return (
    <div className="mt-4 flex items-center gap-2 text-sm">
      {page > 1 && <a className="a-btn-ghost" href={`${base}${sep}page=${page - 1}`}>←</a>}
      <span className="text-muted">{page} / {pages}</span>
      {page < pages && <a className="a-btn-ghost" href={`${base}${sep}page=${page + 1}`}>→</a>}
    </div>
  );
}
