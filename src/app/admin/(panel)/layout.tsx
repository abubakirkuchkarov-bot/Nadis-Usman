import { requireStaffPage } from "@/server/auth/staff";
import { hasPermission, permissionsFor } from "@/server/permissions";
import { getAdminLang } from "@/server/admin-lang";
import { prisma } from "@/server/db";
import { AdminNav, AdminTopbar, type NavBadges } from "@/components/admin/nav";
import { AdminLangProvider } from "@/components/admin/lang";
import { ROLE_LABEL } from "@/lib/admin-i18n/roles";
import { logoutAction } from "../login/actions";


/** Counters next to menu items: work that is waiting for someone. */
async function navBadges(role: Parameters<typeof hasPermission>[0]): Promise<NavBadges> {
  const [payments, fulfil, photos] = await Promise.all([
    hasPermission(role, "payments.view") ? prisma.order.count({ where: { status: "PAYMENT_UNDER_REVIEW" } }) : 0,
    hasPermission(role, "orders.fulfill") ? prisma.order.count({ where: { status: { in: ["PAYMENT_CONFIRMED", "PROCESSING", "PACKED"] } } }) : 0,
    hasPermission(role, "products.edit") ? prisma.photoInboxItem.count() : 0,
  ]);
  return { payments, fulfil, photos };
}

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaffPage();
  const [lang, badges] = await Promise.all([getAdminLang(), navBadges(staff.role)]);
  return (
    <AdminLangProvider lang={lang}>
      <div className="min-h-dvh lg:grid lg:grid-cols-[268px_1fr]">
        <AdminNav permissions={[...permissionsFor(staff.role)]} badges={badges} />
        <div className="min-w-0">
          <AdminTopbar staff={{ name: staff.name, role: ROLE_LABEL[staff.role] }} logout={logoutAction} />
          <main className="mx-auto max-w-[1360px] px-4 py-8 sm:px-6 lg:px-10 lg:py-10">{children}</main>
        </div>
      </div>
    </AdminLangProvider>
  );
}
