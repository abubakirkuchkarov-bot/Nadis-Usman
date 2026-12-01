import { requireStaff } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { audit } from "@/server/audit";

const cell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  const safe = /^[=+\-@]/.test(s) && !/^\+?\d+$/.test(s) ? `'${s}` : s;
  return /[",\n;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export async function GET(req: Request) {
  let staff;
  try { staff = await requireStaff("customers.view"); } catch { return new Response("Forbidden", { status: 403 }); }
  const kind = new URL(req.url).searchParams.get("kind");
  const customers = await prisma.customer.findMany({
    where: kind === "consent" ? { marketingConsent: true } : kind === "registered" ? { passwordHash: { not: null } } : kind === "guest" ? { passwordHash: null } : {},
    orderBy: { createdAt: "asc" },
    include: { _count: { select: { orders: true } } },
  });
  const head = ["first_name", "last_name", "phone", "email", "locale", "orders", "bonus", "marketing_consent", "tags", "created_at"];
  const rows = customers.map((c) => [c.firstName, c.lastName, c.phone, c.email, c.locale, c._count.orders, c.bonusBalance, c.marketingConsent ? "yes" : "no", c.tags.join(" "), c.createdAt.toISOString()].map(cell).join(","));
  await audit({ staffId: staff.id, action: "customer.export", entity: "Customer", data: { count: customers.length, kind } });
  return new Response("﻿" + [head.join(","), ...rows].join("\r\n"), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="customers-${new Date().toISOString().slice(0, 10)}.csv"`, "cache-control": "no-store" },
  });
}
