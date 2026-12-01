import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { formatDate } from "@/lib/format";
import { PageTitle, Empty, Pager } from "@/components/admin/parts";
import type { Prisma } from "@/generated/prisma/client";

export const metadata = { title: "Журнал действий" };
const PER = 50;

export default async function AuditAdmin({ searchParams }: PageProps<"/admin/audit">) {
  await requireStaffPage("audit.view");
  const sp = await searchParams;
  const staffId = typeof sp.staff === "string" ? sp.staff : "";
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const page = Math.max(1, Number(sp.page) || 1);
  const where: Prisma.AuditLogWhereInput = {
    ...(staffId ? { staffId } : {}),
    ...(q ? { OR: [{ action: { contains: q } }, { entity: { contains: q, mode: "insensitive" } }, { entityId: q }] } : {}),
  };
  const [rows, total, staff] = await Promise.all([
    prisma.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PER, take: PER, include: { staff: { select: { name: true } } } }),
    prisma.auditLog.count({ where }),
    prisma.staffUser.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const params = new URLSearchParams({ ...(staffId ? { staff: staffId } : {}), ...(q ? { q } : {}) });
  return (
    <>
      <PageTitle title="Журнал действий" subtitle={`Записей: ${total}. Журнал только для чтения — изменить или удалить записи из админки нельзя.`} />
      <form className="mb-4 flex flex-wrap gap-2" action="/admin/audit">
        <select name="staff" defaultValue={staffId} className="a-input w-56"><option value="">Все сотрудники</option>{staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <input name="q" defaultValue={q} placeholder="Действие (order.status), сущность или ID" className="a-input w-72" />
        <button className="a-btn-ghost">Фильтр</button>
      </form>
      {rows.length ? (
        <div className="a-card overflow-x-auto p-0">
          <table className="a-table">
            <thead><tr><th>Когда</th><th>Кто</th><th>Действие</th><th>Объект</th><th>Данные</th><th>IP</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="whitespace-nowrap text-muted">{formatDate(r.createdAt, "ru", true)}</td>
                  <td>{r.staff?.name ?? "система"}</td>
                  <td className="font-mono text-xs">{r.action}</td>
                  <td className="text-xs">{r.entity}{r.entityId ? <span className="block text-muted">{r.entityId}</span> : null}</td>
                  <td className="max-w-md"><code className="line-clamp-3 break-all text-[11px] text-muted">{r.data ? JSON.stringify(r.data) : ""}</code></td>
                  <td className="text-xs text-muted">{r.ip}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty text="Записей нет." />}
      <Pager page={page} pages={Math.ceil(total / PER)} base={`/admin/audit?${params}`} />
    </>
  );
}
