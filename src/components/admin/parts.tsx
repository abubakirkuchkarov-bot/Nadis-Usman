import type { OrderStatus } from "@/generated/prisma/enums";
import { getDictionary } from "@/lib/i18n";
import { getAdminLang } from "@/server/admin-lang";

/** Page header: small-caps section name, serif title, one-line explanation of what the page is for. */
export function PageTitle({ title, children, subtitle, eyebrow }: { title: string; subtitle?: string; eyebrow?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
      <div className="max-w-3xl">
        {eyebrow && <p className="mb-2 text-[10.5px] uppercase tracking-[0.24em] text-muted">{eyebrow}</p>}
        <h1 className="font-display text-[34px] font-light leading-[1.05] tracking-tight sm:text-[40px]">{title}</h1>
        {subtitle && <p className="mt-2 text-[14px] leading-relaxed text-muted">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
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
      {hint && <span className="mt-1.5 block text-xs leading-relaxed text-muted">{hint}</span>}
    </label>
  );
}

export function Check({ label, name, defaultChecked, value, hint }: { label: string; name: string; defaultChecked?: boolean; value?: string; hint?: string }) {
  return (
    <label className={`flex gap-2.5 text-[14px] ${hint ? "items-start" : "items-center"}`}>
      <input type="checkbox" name={name} value={value} defaultChecked={defaultChecked} className={`size-4 accent-ink ${hint ? "mt-0.5" : ""}`} />
      <span>
        {label}
        {hint && <span className="mt-0.5 block text-xs leading-snug text-muted">{hint}</span>}
      </span>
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

/** Quiet status chip: coloured dot + small caps, readable at a glance without shouting. */
const STATUS_DOT: Record<OrderStatus, string> = {
  AWAITING_PAYMENT: "bg-warn",
  PAYMENT_UNDER_REVIEW: "bg-sky-600",
  PAYMENT_CONFIRMED: "bg-ok",
  PROCESSING: "bg-indigo-500",
  PACKED: "bg-violet-500",
  SHIPPED: "bg-blue-600",
  DELIVERED: "bg-emerald-700",
  CANCELLED: "bg-stone-400",
  REFUNDED: "bg-sale",
};

export async function StatusBadge({ status }: { status: OrderStatus }) {
  const lang = await getAdminLang();
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap border border-line bg-paper px-2 py-0.5 text-[10.5px] font-medium uppercase tracking-[0.1em] text-ink-soft">
      <span className={`size-1.5 rounded-full ${STATUS_DOT[status]}`} aria-hidden />
      {getDictionary(lang).status[status]}
    </span>
  );
}

export function Empty({ text }: { text: string }) {
  return <p className="border border-dashed border-line bg-ivory/60 px-6 py-12 text-center text-[14px] text-muted">{text}</p>;
}

export function Pager({ page, pages, base }: { page: number; pages: number; base: string }) {
  if (pages <= 1) return null;
  const sep = base.includes("?") ? "&" : "?";
  return (
    <div className="mt-6 flex items-center gap-3 text-sm">
      {page > 1 && <a className="a-btn-ghost" href={`${base}${sep}page=${page - 1}`} aria-label="←">←</a>}
      <span className="tabular-nums text-muted">{page} / {pages}</span>
      {page < pages && <a className="a-btn-ghost" href={`${base}${sep}page=${page + 1}`} aria-label="→">→</a>}
    </div>
  );
}

/** Underlined filter tabs with optional counters (status filters, page sections). */
export function Tabs({ items, label }: { items: { href: string; label: string; count?: number; active: boolean }[]; label?: string }) {
  return (
    <nav aria-label={label} className="mb-6 -mt-2 flex gap-6 overflow-x-auto border-b border-line">
      {items.map((i) => (
        <a
          key={i.href}
          href={i.href}
          aria-current={i.active ? "page" : undefined}
          className={`-mb-px flex shrink-0 items-center gap-2 border-b py-3 text-[12px] uppercase tracking-[0.14em] transition ${i.active ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink"}`}
        >
          {i.label}
          {i.count !== undefined && <span className={`text-[11px] tabular-nums ${i.active ? "text-ink-soft" : "text-muted/80"}`}>{i.count}</span>}
        </a>
      ))}
    </nav>
  );
}

/** Search form on top of a list. */
export function SearchBar({ action, q, placeholder, button, hidden = {} }: { action: string; q: string; placeholder: string; button: string; hidden?: Record<string, string> }) {
  return (
    <form className="mb-6 flex max-w-xl gap-2" action={action} role="search">
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <input name="q" defaultValue={q} placeholder={placeholder} className="a-input" aria-label={placeholder} />
      <button className="a-btn-ghost shrink-0">{button}</button>
    </form>
  );
}

const PILL_TONE = { ok: "bg-ok", warn: "bg-warn", muted: "bg-stone-400", danger: "bg-sale", info: "bg-sky-600" } as const;

/** Small status chip in the same style as StatusBadge, for non-order statuses. */
export function Pill({ tone, children }: { tone: keyof typeof PILL_TONE; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap border border-line bg-paper px-2 py-0.5 text-[10.5px] font-medium uppercase tracking-[0.1em] text-ink-soft">
      <span className={`size-1.5 rounded-full ${PILL_TONE[tone]}`} aria-hidden />
      {children}
    </span>
  );
}

/** Row of hairline-separated figures (counts, sums) at the top of a page. */
export function Stats({ items }: { items: { label: string; value: React.ReactNode; note?: React.ReactNode }[] }) {
  return (
    <div className={`mb-8 grid gap-px border border-line bg-line sm:grid-cols-2 ${items.length >= 5 ? "lg:grid-cols-5" : items.length === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
      {items.map((s, n) => (
        <div key={n} className="bg-paper p-5">
          <p className="text-[10.5px] uppercase tracking-[0.16em] text-ink-soft">{s.label}</p>
          <p className="mt-2.5 text-[24px] font-medium leading-none tabular-nums">{s.value}</p>
          {s.note && <p className="mt-2 text-[12px] text-muted tabular-nums">{s.note}</p>}
        </div>
      ))}
    </div>
  );
}

/** Hairline list of expandable rows (categories, promo codes, banners): summary line + edit form inside. */
export function Rows({ children }: { children: React.ReactNode }) {
  return <div className="border border-line bg-paper">{children}</div>;
}

export function Row({ summary, children, open, action }: { summary: React.ReactNode; children: React.ReactNode; open?: boolean; action?: string }) {
  return (
    <details className="group border-b border-line last:border-b-0" open={open}>
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-6 py-4 transition hover:bg-ivory">
        <span className="text-muted transition group-open:rotate-90" aria-hidden>›</span>
        {summary}
        {action && <span className="ml-auto text-[11px] uppercase tracking-[0.14em] text-ink-soft">{action}</span>}
      </summary>
      <div className="border-t border-line bg-ivory/50 px-6 py-6">{children}</div>
    </details>
  );
}
