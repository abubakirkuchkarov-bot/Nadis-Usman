import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { PERMISSIONS, hasPermission } from "@/server/permissions";
import { formatDate } from "@/lib/format";
import { PageTitle, Field, Check, Select } from "@/components/admin/parts";
import { ActionForm } from "@/components/admin/ui";
import { createStaff, updateStaff } from "./actions";

export const metadata = { title: "Сотрудники" };
const ROLES = [
  { value: "OWNER", label: "Владелец — полный доступ" },
  { value: "MANAGER", label: "Менеджер — заказы, оплаты, клиенты" },
  { value: "WAREHOUSE", label: "Склад — товары, остатки, отгрузка" },
  { value: "MARKETER", label: "Маркетолог — скидки, промокоды, контент" },
];

export default async function StaffAdmin() {
  const me = await requireStaffPage("staff.edit");
  const staff = await prisma.staffUser.findMany({ orderBy: [{ isActive: "desc" }, { createdAt: "asc" }] });
  return (
    <>
      <PageTitle title="Сотрудники и роли" subtitle="Права проверяются на сервере при каждом действии. Смена роли, пароля или отключение завершает все сессии сотрудника." />
      <div className="space-y-3">
        {staff.map((s) => (
          <details key={s.id} className="a-card">
            <summary className="flex cursor-pointer flex-wrap items-center gap-3">
              <span className="font-medium">{s.name}</span>
              <span className="text-xs text-muted">{s.email} · {s.role}{s.id === me.id ? " · это вы" : ""}{s.isActive ? "" : " · отключён"}</span>
              <span className="text-xs text-muted">вход: {s.lastLoginAt ? formatDate(s.lastLoginAt, "ru", true) : "не входил"}</span>
            </summary>
            <ActionForm action={updateStaff} submit="Сохранить" className="mt-4 grid gap-3 md:grid-cols-4">
              <input type="hidden" name="id" value={s.id} />
              <Field label="Имя" name="name" required defaultValue={s.name} />
              <Select label="Роль" name="role" defaultValue={s.role} options={ROLES} />
              <Field label="Новый пароль" name="password" type="password" hint="Пусто — не менять" />
              <div className="flex items-end pb-2"><Check label="Активен" name="isActive" defaultChecked={s.isActive} /></div>
            </ActionForm>
          </details>
        ))}
        <details className="a-card">
          <summary className="cursor-pointer font-medium">+ Новый сотрудник</summary>
          <ActionForm action={createStaff} submit="Создать" resetOnSuccess className="mt-4 grid gap-3 md:grid-cols-4">
            <Field label="Email" name="email" type="email" required />
            <Field label="Имя" name="name" required />
            <Select label="Роль" name="role" defaultValue="MANAGER" options={ROLES} />
            <Field label="Пароль" name="password" type="password" required hint="≥ 10 символов, буквы и цифры" />
          </ActionForm>
        </details>
      </div>
      <section className="a-card mt-8 overflow-x-auto">
        <h2 className="mb-3 text-sm font-semibold">Матрица прав</h2>
        <table className="a-table">
          <thead><tr><th>Право</th>{(["OWNER", "MANAGER", "WAREHOUSE", "MARKETER"] as const).map((r) => <th key={r}>{r}</th>)}</tr></thead>
          <tbody>
            {PERMISSIONS.map((p) => (
              <tr key={p}><td className="font-mono text-xs">{p}</td>{(["OWNER", "MANAGER", "WAREHOUSE", "MARKETER"] as const).map((r) => <td key={r}>{hasPermission(r, p) ? "✓" : ""}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
