import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "../db";
import { hashToken, newToken, verifyPassword } from "./tokens";
import { hasPermission, type Permission, ForbiddenError } from "../permissions";
import { enforceRateLimit } from "../rate-limit";
import { audit } from "../audit";
import { Errors } from "../errors";

export const STAFF_COOKIE = "nds_admin";
const SESSION_HOURS = 12;

export type StaffContext = { id: string; name: string; email: string; role: import("@/generated/prisma/enums").StaffRole };

export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim();
}

export async function staffLogin(email: string, password: string) {
  const ip = await clientIp();
  await enforceRateLimit(`staff-login:${ip}`, 10, 15 * 60);
  await enforceRateLimit(`staff-login:${email.toLowerCase()}`, 8, 15 * 60);
  const staff = await prisma.staffUser.findUnique({ where: { email: email.toLowerCase().trim() } });
  // Always run bcrypt to keep timing similar for unknown emails.
  const ok = await verifyPassword(password, staff?.passwordHash ?? "$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinva");
  if (!staff || !ok || !staff.isActive) {
    await audit({ action: "auth.login_failed", entity: "StaffUser", entityId: staff?.id, data: { email }, ip });
    throw Errors.unauthorized();
  }
  const token = newToken();
  const h = await headers();
  await prisma.staffSession.create({
    data: {
      id: hashToken(token),
      staffId: staff.id,
      expiresAt: new Date(Date.now() + SESSION_HOURS * 3600_000),
      ip,
      userAgent: h.get("user-agent")?.slice(0, 300) ?? null,
    },
  });
  await prisma.staffUser.update({ where: { id: staff.id }, data: { lastLoginAt: new Date() } });
  await audit({ staffId: staff.id, action: "auth.login", entity: "StaffUser", entityId: staff.id, ip });
  (await cookies()).set(STAFF_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_HOURS * 3600,
  });
  return staff;
}

export async function staffLogout() {
  const jar = await cookies();
  const token = jar.get(STAFF_COOKIE)?.value;
  if (token) await prisma.staffSession.deleteMany({ where: { id: hashToken(token) } });
  jar.delete(STAFF_COOKIE);
}

export async function getStaff(): Promise<StaffContext | null> {
  const token = (await cookies()).get(STAFF_COOKIE)?.value;
  if (!token) return null;
  const session = await prisma.staffSession.findUnique({
    where: { id: hashToken(token) },
    include: { staff: { select: { id: true, name: true, email: true, role: true, isActive: true } } },
  });
  if (!session || session.expiresAt < new Date() || !session.staff.isActive) return null;
  const { isActive: _a, ...staff } = session.staff;
  void _a;
  return staff;
}

/** For pages: redirects to login when signed out, 403 page when lacking rights. */
export async function requireStaffPage(permission?: Permission): Promise<StaffContext> {
  const staff = await getStaff();
  if (!staff) redirect("/admin/login");
  if (permission && !hasPermission(staff.role, permission)) redirect("/admin?forbidden=" + permission);
  return staff;
}

/** For server actions / route handlers: throws, never trusts the UI. */
export async function requireStaff(permission?: Permission): Promise<StaffContext> {
  const staff = await getStaff();
  if (!staff) throw Errors.unauthorized();
  if (permission && !hasPermission(staff.role, permission)) throw new ForbiddenError(permission);
  return staff;
}
