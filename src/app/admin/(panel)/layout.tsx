import { requireStaffPage } from "@/server/auth/staff";
import { permissionsFor } from "@/server/permissions";
import { AdminNav } from "@/components/admin/nav";
import { logoutAction } from "../login/actions";

const ROLE_LABEL = { OWNER: "Владелец", MANAGER: "Менеджер", WAREHOUSE: "Склад", MARKETER: "Маркетолог" } as const;

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaffPage();
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[240px_1fr]">
      <AdminNav permissions={[...permissionsFor(staff.role)]} staff={{ name: staff.name, role: ROLE_LABEL[staff.role] }} logout={logoutAction} />
      <main className="min-w-0 p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  );
}
