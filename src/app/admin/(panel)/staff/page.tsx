import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { PERMISSIONS, hasPermission } from "@/server/permissions";
import { getAdminLang, adminTitle } from "@/server/admin-lang";
import { makeT } from "@/lib/admin-i18n";
import { ROLE_HINT, ROLE_LABEL, PERMISSION_LABEL } from "@/lib/admin-i18n/roles";
import { formatDate } from "@/lib/format";
import { PageTitle, Field, Check, Select, Pill, Rows, Row } from "@/components/admin/parts";
import { ActionForm } from "@/components/admin/ui";
import { createStaff, updateStaff } from "./actions";

export const generateMetadata = adminTitle("Сотрудники");
const ROLE_KEYS = ["OWNER", "MANAGER", "WAREHOUSE", "MARKETER"] as const;

export default async function StaffAdmin() {
  const me = await requireStaffPage("staff.edit");
  const lang = await getAdminLang();
  const t = makeT(lang);
  const roles = ROLE_KEYS.map((r) => ({ value: r, label: `${t(ROLE_LABEL[r])} — ${t(ROLE_HINT[r])}` }));
  const staff = await prisma.staffUser.findMany({ orderBy: [{ isActive: "desc" }, { createdAt: "asc" }] });
  return (
    <>
      <PageTitle eyebrow={t("Магазин")} title={t("Сотрудники и роли")} subtitle={t("Права проверяются на сервере при каждом действии. Смена роли, пароля или отключение завершает все сессии сотрудника.")} />
      <Rows>
        {staff.map((s) => (
          <Row
            key={s.id}
            action={t("Изменить")}
            summary={
              <>
                <span className="font-medium">{s.name}</span>
                <Pill tone={s.isActive ? "ok" : "muted"}>{t(ROLE_LABEL[s.role])}</Pill>
                {s.id === me.id && <span className="text-[11px] uppercase tracking-[0.14em] text-muted">{t("это вы")}</span>}
                {!s.isActive && <Pill tone="danger">{t("отключён")}</Pill>}
                <span className="text-xs text-muted">{s.email} · {t("вход")}: {s.lastLoginAt ? formatDate(s.lastLoginAt, lang, true) : t("не входил")}</span>
              </>
            }
          >
            <ActionForm action={updateStaff} submit={t("Сохранить")} className="grid gap-4 md:grid-cols-4">
              <input type="hidden" name="id" value={s.id} />
              <Field label={t("Имя")} name="name" required defaultValue={s.name} />
              <Select label={t("Роль")} name="role" defaultValue={s.role} options={roles} />
              <Field label={t("Новый пароль")} name="password" type="password" hint={t("Пусто — не менять")} />
              <div className="flex items-end pb-2.5"><Check label={t("Активен")} name="isActive" defaultChecked={s.isActive} /></div>
            </ActionForm>
          </Row>
        ))}
        <Row summary={<span className="text-[12px] font-medium uppercase tracking-[0.14em]">+ {t("Новый сотрудник")}</span>}>
          <ActionForm action={createStaff} submit={t("Создать")} resetOnSuccess className="grid gap-4 md:grid-cols-4">
            <Field label="Email" name="email" type="email" required />
            <Field label={t("Имя")} name="name" required />
            <Select label={t("Роль")} name="role" defaultValue="MANAGER" options={roles} />
            <Field label={t("Пароль")} name="password" type="password" required hint={t("≥ 10 символов, буквы и цифры")} />
          </ActionForm>
        </Row>
      </Rows>
      <section className="a-card mt-10 overflow-x-auto">
        <h2 className="a-h2">{t("Матрица прав")}</h2>
        <p className="a-hint mb-5 mt-1">{t("Что может каждая роль. Роли фиксированы, права проверяются на сервере.")}</p>
        <table className="a-table">
          <thead><tr><th>{t("Право")}</th>{ROLE_KEYS.map((r) => <th key={r} className="text-center">{t(ROLE_LABEL[r])}</th>)}</tr></thead>
          <tbody>
            {PERMISSIONS.map((p) => (
              <tr key={p}>
                <td>{t(PERMISSION_LABEL[p] ?? p)}<span className="block font-mono text-[10.5px] text-muted">{p}</span></td>
                {ROLE_KEYS.map((r) => <td key={r} className="text-center">{hasPermission(r, p) ? <span aria-label={t("да")}>✓</span> : <span className="text-line" aria-label={t("нет")}>—</span>}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
