import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { getAdminLang, adminTitle } from "@/server/admin-lang";
import { makeT } from "@/lib/admin-i18n";
import { formatDate } from "@/lib/format";
import { PageTitle, Empty, Pager } from "@/components/admin/parts";
import type { Prisma } from "@/generated/prisma/client";

export const generateMetadata = adminTitle("Журнал действий");
const PER = 50;

export default async function AuditAdmin({ searchParams }: PageProps<"/admin/audit">) {
  await requireStaffPage("audit.view");
  const lang = await getAdminLang();
  const t = makeT(lang);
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
      <PageTitle eyebrow={t("Магазин")} title={t("Журнал действий")} subtitle={t("Кто, что и когда изменил. Журнал только для чтения — изменить или удалить записи из админки нельзя.")} />
      <form className="mb-6 flex flex-wrap gap-2" action="/admin/audit" role="search">
        <select name="staff" defaultValue={staffId} className="a-input w-56" aria-label={t("Сотрудник")}><option value="">{t("Все сотрудники")}</option>{staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <input name="q" defaultValue={q} placeholder={t("Действие (order.status), сущность или ID")} aria-label={t("Действие (order.status), сущность или ID")} className="a-input w-80 max-w-full" />
        <button className="a-btn-ghost">{t("Фильтр")}</button>
      </form>
      {rows.length ? (
        <div className="a-card overflow-x-auto p-0 pt-4">
          <table className="a-table">
            <thead><tr><th>{t("Когда")}</th><th>{t("Кто")}</th><th>{t("Действие")}</th><th>{t("Объект")}</th><th>{t("Данные")}</th><th>IP</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="whitespace-nowrap text-muted">{formatDate(r.createdAt, lang, true)}</td>
                  <td>{r.staff?.name ?? t("система")}</td>
                  <td className="font-mono text-xs">{r.action}</td>
                  <td className="text-xs">{r.entity}{r.entityId ? <span className="block text-muted">{r.entityId}</span> : null}</td>
                  <td className="max-w-md"><code className="line-clamp-3 break-all text-[11px] text-muted">{r.data ? JSON.stringify(r.data) : ""}</code></td>
                  <td className="text-xs text-muted">{r.ip}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="border-t border-line px-3 py-3 text-xs text-muted">{t("Записей: {n}", { n: total })}</p>
        </div>
      ) : <Empty text={t("Записей нет.")} />}
      <Pager page={page} pages={Math.ceil(total / PER)} base={`/admin/audit?${params}`} />
    
    </>
  );
}
