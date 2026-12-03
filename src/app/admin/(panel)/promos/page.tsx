import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { getAdminLang, adminTitle } from "@/server/admin-lang";
import { makeT, type T, type AdminLang } from "@/lib/admin-i18n";
import { formatDate, formatMoney } from "@/lib/format";
import { PageTitle, Field, Check, Select, Pill, Rows, Row } from "@/components/admin/parts";
import { ActionForm, Submit } from "@/components/admin/ui";
import { deletePromo, savePromo } from "./actions";

export const generateMetadata = adminTitle("Промокоды");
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
  const lang = await getAdminLang();
  const t = makeT(lang);
  const { promos, categories, sums } = await load();
  const now = new Date();
  return (
    <>
      <PageTitle eyebrow={t("Продвижение")} title={t("Промокоды")} subtitle={t("Процент или фиксированная сумма, первый заказ, комплект от N вещей, даты, лимиты, минимальная сумма, категории.")} />
      <Rows>
        {promos.map((p) => {
          const live = p.isActive && (!p.startsAt || p.startsAt <= now) && (!p.endsAt || p.endsAt >= now) && (p.usageLimit == null || p.usedCount < p.usageLimit);
          return (
            <Row
              key={p.id}
              action={t("Изменить")}
              summary={
                <>
                  <span className="font-mono text-[15px] font-medium tracking-wider">{p.code}</span>
                  <span>{p.type === "PERCENT" ? `−${p.value}%` : `−${formatMoney(p.value, lang)}`}</span>
                  <Pill tone={live ? "ok" : "muted"}>{live ? t("действует") : t("не действует")}</Pill>
                  <span className="text-xs text-muted">
                    {t("использован {n}", { n: p.usedCount })}{p.usageLimit ? ` / ${p.usageLimit}` : ""} · {t("скидок на {sum}", { sum: formatMoney(sums.find((s) => s.promoId === p.id)?._sum.amount ?? 0, lang) })}
                    {p.endsAt ? ` · ${t("до {date}", { date: formatDate(p.endsAt, lang) })}` : ""}
                  </span>
                </>
              }
            >
              <ActionForm action={savePromo} submit={t("Сохранить")}>
                <input type="hidden" name="id" value={p.id} />
                <PromoFields t={t} lang={lang} p={p} categories={categories} />
              </ActionForm>
              <ActionForm action={deletePromo} confirm={t("Удалить {code}?", { code: p.code })} className="mt-6 border-t border-line pt-4">
                <input type="hidden" name="id" value={p.id} />
                <Submit label={t("Удалить")} danger />
              </ActionForm>
            </Row>
          );
        })}
        <Row open={!promos.length} summary={<span className="text-[12px] font-medium uppercase tracking-[0.14em]">+ {t("Новый промокод")}</span>}>
          <ActionForm action={savePromo} submit={t("Создать")} resetOnSuccess>
            <PromoFields t={t} lang={lang} categories={categories} />
          </ActionForm>
        </Row>
      </Rows>
    </>
  );
}

function PromoFields({ t, lang, p, categories }: { t: T; lang: AdminLang; p?: Promo; categories: { id: string; nameRu: string; nameUz: string }[] }) {
  const sel = new Set(p?.categories.map((c) => c.id));
  return (
    <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-4">
        <Field label={t("Код")} name="code" required defaultValue={p?.code} placeholder="WELCOME10" />
        <Select label={t("Тип")} name="type" defaultValue={p?.type ?? "PERCENT"} options={[{ value: "PERCENT", label: t("Процент") }, { value: "FIXED", label: t("Сумма, сум") }]} />
        <Field label={t("Значение")} name="value" type="number" min={1} required defaultValue={p?.value} />
        <Field label={t("Описание (внутр.)")} name="description" defaultValue={p?.description} />
        <Field label={t("Мин. сумма заказа")} name="minSubtotal" type="number" min={0} defaultValue={p?.minSubtotal ?? 0} />
        <Field label={t("Комплект: от N вещей")} name="minQuantity" type="number" min={0} defaultValue={p?.minQuantity ?? 0} hint={t("0 — без условия")} />
        <Field label={t("Лимит использований")} name="usageLimit" type="number" min={0} defaultValue={p?.usageLimit} hint={t("пусто — без лимита")} />
        <Field label={t("Лимит на клиента")} name="perCustomerLimit" type="number" min={0} defaultValue={p?.perCustomerLimit} />
        <Field label={t("Начало (Ташкент)")} name="startsAt" type="datetime-local" defaultValue={p ? dt(p.startsAt) : ""} />
        <Field label={t("Окончание (Ташкент)")} name="endsAt" type="datetime-local" defaultValue={p ? dt(p.endsAt) : ""} />
        <div className="flex flex-col justify-end gap-2.5 pb-1 md:col-span-2">
          <Check label={t("Активен")} name="isActive" defaultChecked={p?.isActive ?? true} />
          <Check label={t("Только первый заказ")} name="firstOrderOnly" defaultChecked={p?.firstOrderOnly} />
          <Check label={t("Публичный (можно анонсировать в Telegram-боте)")} name="isPublic" defaultChecked={p?.isPublic} />
        </div>
      </div>
      <fieldset>
        <legend className="a-label">{t("Только для категорий (пусто — на весь заказ)")}</legend>
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <label key={c.id} className="flex cursor-pointer items-center gap-2 border border-line bg-paper px-3 py-1.5 text-sm transition hover:border-ink has-[:checked]:border-ink has-[:checked]:bg-milk">
              <input type="checkbox" name="categoryIds[]" value={c.id} defaultChecked={sel.has(c.id)} className="accent-ink" /> {(lang === "uz" && c.nameUz) || c.nameRu}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
