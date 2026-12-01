import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { formatDate, formatMoney } from "@/lib/format";
import { PageTitle, Field, Check, Select } from "@/components/admin/parts";
import { ActionForm, Submit } from "@/components/admin/ui";
import { deletePromo, savePromo } from "./actions";

export const metadata = { title: "Промокоды" };
const dt = (d: Date | null) => (d ? new Date(d.getTime() + 5 * 3600_000).toISOString().slice(0, 16) : "");

type Promo = Awaited<ReturnType<typeof load>>["promos"][number];
async function load() {
  const [promos, categories] = await Promise.all([
    prisma.promoCode.findMany({ orderBy: { createdAt: "desc" }, include: { categories: { select: { id: true, nameRu: true } }, _count: { select: { redemptions: true } } } }),
    prisma.category.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);
  const sums = await prisma.promoRedemption.groupBy({ by: ["promoId"], _sum: { amount: true } });
  return { promos, categories, sums };
}

export default async function PromosAdmin() {
  await requireStaffPage("promos.edit");
  const { promos, categories, sums } = await load();
  const now = new Date();
  return (
    <>
      <PageTitle title="Промокоды" subtitle="Процент или фиксированная сумма, первый заказ, комплект от N вещей, даты, лимиты, минимальная сумма, категории." />
      <div className="space-y-3">
        {promos.map((p) => {
          const live = p.isActive && (!p.startsAt || p.startsAt <= now) && (!p.endsAt || p.endsAt >= now) && (p.usageLimit == null || p.usedCount < p.usageLimit);
          return (
            <details key={p.id} className="a-card">
              <summary className="flex cursor-pointer flex-wrap items-center gap-3">
                <span className="font-mono font-semibold">{p.code}</span>
                <span>{p.type === "PERCENT" ? `−${p.value}%` : `−${formatMoney(p.value)}`}</span>
                <span className={`rounded px-2 text-xs ${live ? "bg-emerald-100 text-emerald-900" : "bg-stone-200"}`}>{live ? "действует" : "не действует"}</span>
                <span className="text-xs text-muted">использован {p.usedCount}{p.usageLimit ? ` / ${p.usageLimit}` : ""} · скидок на {formatMoney(sums.find((s) => s.promoId === p.id)?._sum.amount ?? 0)}{p.endsAt ? ` · до ${formatDate(p.endsAt, "ru")}` : ""}</span>
              </summary>
              <ActionForm action={savePromo} submit="Сохранить" className="mt-4">
                <input type="hidden" name="id" value={p.id} />
                <PromoFields p={p} categories={categories} />
              </ActionForm>
              <ActionForm action={deletePromo} confirm={`Удалить ${p.code}?`} className="mt-3">
                <input type="hidden" name="id" value={p.id} />
                <Submit label="Удалить" danger />
              </ActionForm>
            </details>
          );
        })}
        <details className="a-card" open={!promos.length}>
          <summary className="cursor-pointer font-medium">+ Новый промокод</summary>
          <ActionForm action={savePromo} submit="Создать" resetOnSuccess className="mt-4">
            <PromoFields categories={categories} />
          </ActionForm>
        </details>
      </div>
    </>
  );
}

function PromoFields({ p, categories }: { p?: Promo; categories: { id: string; nameRu: string }[] }) {
  const sel = new Set(p?.categories.map((c) => c.id));
  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-4">
        <Field label="Код" name="code" required defaultValue={p?.code} placeholder="WELCOME10" />
        <Select label="Тип" name="type" defaultValue={p?.type ?? "PERCENT"} options={[{ value: "PERCENT", label: "Процент" }, { value: "FIXED", label: "Сумма, UZS" }]} />
        <Field label="Значение" name="value" type="number" min={1} required defaultValue={p?.value} />
        <Field label="Описание (внутр.)" name="description" defaultValue={p?.description} />
        <Field label="Мин. сумма заказа" name="minSubtotal" type="number" min={0} defaultValue={p?.minSubtotal ?? 0} />
        <Field label="Комплект: от N вещей" name="minQuantity" type="number" min={0} defaultValue={p?.minQuantity ?? 0} hint="0 — без условия" />
        <Field label="Лимит использований" name="usageLimit" type="number" min={0} defaultValue={p?.usageLimit} hint="пусто — без лимита" />
        <Field label="Лимит на клиента" name="perCustomerLimit" type="number" min={0} defaultValue={p?.perCustomerLimit} />
        <Field label="Начало (Ташкент)" name="startsAt" type="datetime-local" defaultValue={p ? dt(p.startsAt) : ""} />
        <Field label="Окончание (Ташкент)" name="endsAt" type="datetime-local" defaultValue={p ? dt(p.endsAt) : ""} />
        <div className="flex flex-col justify-end gap-2 pb-1 md:col-span-2">
          <Check label="Активен" name="isActive" defaultChecked={p?.isActive ?? true} />
          <Check label="Только первый заказ" name="firstOrderOnly" defaultChecked={p?.firstOrderOnly} />
          <Check label="Публичный (можно анонсировать в Telegram-боте)" name="isPublic" defaultChecked={p?.isPublic} />
        </div>
      </div>
      <fieldset>
        <legend className="a-label">Только для категорий (пусто — на весь заказ)</legend>
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <label key={c.id} className="flex items-center gap-1 rounded border border-line px-2 py-1 text-sm">
              <input type="checkbox" name="categoryIds[]" value={c.id} defaultChecked={sel.has(c.id)} className="accent-ink" /> {c.nameRu}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
