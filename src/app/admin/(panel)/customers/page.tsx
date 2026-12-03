import Link from "next/link";
import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { getAdminLang, adminTitle } from "@/server/admin-lang";
import { makeT } from "@/lib/admin-i18n";
import { formatDate, formatMoney } from "@/lib/format";
import { normalizePhone } from "@/lib/phone";
import { PageTitle, Empty, Pager, Tabs, Pill } from "@/components/admin/parts";
import type { Prisma } from "@/generated/prisma/client";

export const generateMetadata = adminTitle("Клиенты");
const PER = 40;

export default async function CustomersAdmin({ searchParams }: PageProps<"/admin/customers">) {
  await requireStaffPage("customers.view");
  const lang = await getAdminLang();
  const t = makeT(lang);
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const kind = sp.kind === "registered" || sp.kind === "guest" || sp.kind === "consent" ? sp.kind : "";
  const page = Math.max(1, Number(sp.page) || 1);
  const phone = q ? normalizePhone(q) : null;
  const where: Prisma.CustomerWhereInput = {
    ...(kind === "registered" ? { passwordHash: { not: null } } : kind === "guest" ? { passwordHash: null } : kind === "consent" ? { marketingConsent: true } : {}),
    ...(q ? { OR: [{ firstName: { contains: q, mode: "insensitive" } }, { lastName: { contains: q, mode: "insensitive" } }, { email: { contains: q.toLowerCase() } }, ...(phone ? [{ phone }] : [{ phone: { contains: q.replace(/\D/g, "") || "__" } }]), { tags: { has: q.toLowerCase() } }] } : {}),
  };
  const [customers, total] = await Promise.all([
    prisma.customer.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PER, take: PER, include: { _count: { select: { orders: true } } } }),
    prisma.customer.count({ where }),
  ]);
  const ids = customers.map((c) => c.id);
  const spent = ids.length
    ? await prisma.order.groupBy({ by: ["customerId"], where: { customerId: { in: ids }, status: { in: ["PAYMENT_CONFIRMED", "PROCESSING", "PACKED", "SHIPPED", "DELIVERED"] } }, _sum: { total: true } })
    : [];
  const spentOf = (id: string) => spent.find((s) => s.customerId === id)?._sum.total ?? 0;
  const params = new URLSearchParams({ ...(q ? { q } : {}), ...(kind ? { kind } : {}) });
  const tab = (k: string) => `/admin/customers?${new URLSearchParams({ ...(q ? { q } : {}), ...(k ? { kind: k } : {}) })}`;
  return (
    <>
      <PageTitle eyebrow={t("Клиенты")} title={t("Клиенты (CRM)")} subtitle={t("Все покупатели магазина. Гостевые заказы объединяются по номеру телефона, поэтому история не теряется.")}>
        <a className="a-btn-ghost" href={`/api/admin/exports/customers?${params}`}>{t("Экспорт CSV")}</a>
      </PageTitle>
      <Tabs
        label={t("Фильтр")}
        items={[
          { href: tab(""), label: t("Все"), active: !kind },
          { href: tab("registered"), label: t("С аккаунтом"), active: kind === "registered" },
          { href: tab("guest"), label: t("Только гостевые заказы"), active: kind === "guest" },
          { href: tab("consent"), label: t("Согласие на рассылку"), active: kind === "consent" },
        ]}
      />
      <form className="mb-6 flex max-w-xl gap-2" action="/admin/customers" role="search">
        {kind && <input type="hidden" name="kind" value={kind} />}
        <input name="q" defaultValue={q} placeholder={t("Имя, телефон, email или тег")} aria-label={t("Имя, телефон, email или тег")} className="a-input" />
        <button className="a-btn-ghost shrink-0">{t("Найти")}</button>
      </form>
      {customers.length ? (
        <div className="a-card overflow-x-auto p-0 pt-4">
          <table className="a-table">
            <thead><tr><th>{t("Клиент")}</th><th>{t("Контакты")}</th><th>{t("Заказы")}</th><th>{t("Оплачено")}</th><th>{t("Бонусы")}</th><th>{t("С нами с")}</th></tr></thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link href={`/admin/customers/${c.id}`} className="font-medium underline-offset-4 hover:underline">{c.firstName} {c.lastName}</Link>
                    <span className="mt-1 flex flex-wrap items-center gap-1.5">
                      <Pill tone={c.passwordHash ? "ok" : "muted"}>{c.passwordHash ? t("аккаунт") : t("гость")}</Pill>
                      {c.tags.map((tag) => <span key={tag} className="text-[11px] text-muted">#{tag}</span>)}
                    </span>
                  </td>
                  <td className="whitespace-nowrap">{c.phone}<span className="block text-xs text-muted">{c.email}</span></td>
                  <td className="tabular-nums">{c._count.orders}</td>
                  <td className="whitespace-nowrap tabular-nums">{formatMoney(spentOf(c.id), lang)}</td>
                  <td className="tabular-nums">{c.bonusBalance}</td>
                  <td className="whitespace-nowrap text-muted">{formatDate(c.createdAt, lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="border-t border-line px-3 py-3 text-xs text-muted">{t("Найдено: {n}", { n: total })}</p>
        </div>
      ) : <Empty text={q || kind ? t("Клиентов не найдено.") : t("Клиентов пока нет. Они появятся после первого заказа или регистрации.")} />}
      <Pager page={page} pages={Math.ceil(total / PER)} base={`/admin/customers?${params}`} />
    </>
  );
}
