import Link from "next/link";
import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { formatDate, formatMoney } from "@/lib/format";
import { normalizePhone } from "@/lib/phone";
import { PageTitle, Empty, Pager } from "@/components/admin/parts";
import type { Prisma } from "@/generated/prisma/client";

export const metadata = { title: "Клиенты" };
const PER = 40;

export default async function CustomersAdmin({ searchParams }: PageProps<"/admin/customers">) {
  await requireStaffPage("customers.view");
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
  return (
    <>
      <PageTitle title="Клиенты (CRM)" subtitle={`Найдено: ${total}. Гостевые заказы объединяются по номеру телефона.`}>
        <a className="a-btn-ghost" href={`/api/admin/exports/customers?${params}`}>Экспорт CSV</a>
      </PageTitle>
      <form className="mb-4 flex flex-wrap gap-2" action="/admin/customers">
        <input name="q" defaultValue={q} placeholder="Имя, телефон, email или тег" className="a-input w-72" />
        <select name="kind" defaultValue={kind} className="a-input w-56">
          <option value="">Все</option>
          <option value="registered">С аккаунтом</option>
          <option value="guest">Только гостевые заказы</option>
          <option value="consent">Согласие на рассылку</option>
        </select>
        <button className="a-btn-ghost">Найти</button>
      </form>
      {customers.length ? (
        <div className="a-card overflow-x-auto p-0">
          <table className="a-table">
            <thead><tr><th>Клиент</th><th>Контакты</th><th>Заказы</th><th>Оплачено</th><th>Бонусы</th><th>С нами с</th></tr></thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link href={`/admin/customers/${c.id}`} className="font-medium hover:underline">{c.firstName} {c.lastName}</Link>
                    <span className="block text-xs text-muted">{c.passwordHash ? "аккаунт" : "гость"}{c.tags.length ? ` · ${c.tags.join(", ")}` : ""}</span>
                  </td>
                  <td>{c.phone}<span className="block text-xs text-muted">{c.email}</span></td>
                  <td className="tabular-nums">{c._count.orders}</td>
                  <td className="tabular-nums">{formatMoney(spentOf(c.id))}</td>
                  <td className="tabular-nums">{c.bonusBalance}</td>
                  <td className="text-muted">{formatDate(c.createdAt, "ru")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty text="Клиентов не найдено." />}
      <Pager page={page} pages={Math.ceil(total / PER)} base={`/admin/customers?${params}`} />
    </>
  );
}
