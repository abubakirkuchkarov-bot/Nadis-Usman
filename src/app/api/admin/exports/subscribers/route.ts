import { requireStaff } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { audit } from "@/server/audit";

export async function GET() {
  let staff;
  try { staff = await requireStaff("marketing.edit"); } catch { return new Response("Forbidden", { status: 403 }); }
  const subs = await prisma.subscriber.findMany({ where: { unsubscribedAt: null }, orderBy: { createdAt: "asc" } });
  await audit({ staffId: staff.id, action: "subscriber.export", entity: "Subscriber", data: { count: subs.length } });
  const body = ["email,locale,consent_at", ...subs.map((s) => `${s.email},${s.locale},${s.consentAt.toISOString()}`)].join("\r\n");
  return new Response("﻿" + body, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="subscribers-${new Date().toISOString().slice(0, 10)}.csv"`, "cache-control": "no-store" } });
}
