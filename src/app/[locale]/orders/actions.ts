"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/server/db";
import { normalizePhone } from "@/lib/phone";
import { rateLimit } from "@/server/rate-limit";
import { clientIp } from "@/server/auth/staff";

/** Guest order lookup: needs both the order number and the phone used at checkout. */
export async function lookupOrder(_: unknown, form: FormData): Promise<{ error: string } | undefined> {
  const locale = String(form.get("locale") ?? "ru");
  const number = String(form.get("number") ?? "").trim().toUpperCase();
  const phone = normalizePhone(String(form.get("phone") ?? ""));
  const rl = await rateLimit(`lookup:${await clientIp()}`, 10, 600);
  if (!rl.ok) return { error: "RATE_LIMITED" };
  if (!number || !phone) return { error: "NOT_FOUND" };
  const o = await prisma.order.findFirst({ where: { number, phone }, select: { publicToken: true } });
  if (!o) return { error: "NOT_FOUND" };
  redirect(`/${locale}/order/${o.publicToken}`);
}
