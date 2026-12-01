import "server-only";
import { cookies } from "next/headers";
import { prisma } from "../db";
import { hashPassword, hashToken, newToken, verifyPassword } from "./tokens";
import { Errors } from "../errors";
import { normalizePhone } from "@/lib/phone";
import { enforceRateLimit } from "../rate-limit";
import { clientIp } from "./staff";

export const CUSTOMER_COOKIE = "nds_session";
const SESSION_DAYS = 30;

async function startSession(customerId: string) {
  const token = newToken();
  await prisma.customerSession.create({
    data: { id: hashToken(token), customerId, expiresAt: new Date(Date.now() + SESSION_DAYS * 86400_000) },
  });
  await prisma.customer.update({ where: { id: customerId }, data: { lastLoginAt: new Date() } });
  (await cookies()).set(CUSTOMER_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
}

export async function getCustomer() {
  const token = (await cookies()).get(CUSTOMER_COOKIE)?.value;
  if (!token) return null;
  const s = await prisma.customerSession.findUnique({
    where: { id: hashToken(token) },
    include: {
      customer: {
        select: { id: true, firstName: true, lastName: true, phone: true, email: true, bonusBalance: true, locale: true, marketingConsent: true, telegramChatId: true },
      },
    },
  });
  if (!s || s.expiresAt < new Date()) return null;
  return s.customer;
}
export type CurrentCustomer = NonNullable<Awaited<ReturnType<typeof getCustomer>>>;

export async function registerCustomer(input: {
  firstName: string;
  lastName: string;
  phone: string;
  email?: string;
  password: string;
  locale: string;
  marketingConsent: boolean;
}) {
  await enforceRateLimit(`register:${await clientIp()}`, 10, 3600);
  const phone = normalizePhone(input.phone);
  if (!phone) throw Errors.invalid("INVALID_PHONE");
  const email = input.email?.trim().toLowerCase() || null;
  const existing = await prisma.customer.findFirst({
    where: { OR: [{ phone }, ...(email ? [{ email }] : [])] },
  });
  if (existing?.passwordHash) throw Errors.invalid("ACCOUNT_EXISTS");
  if (email && existing && existing.email && existing.email !== email) throw Errors.invalid("ACCOUNT_EXISTS");
  const passwordHash = await hashPassword(input.password);
  const consent = input.marketingConsent ? { marketingConsent: true, consentAt: new Date() } : {};
  // A guest CRM record with the same phone (from earlier guest orders) is
  // upgraded into an account: the phone is unique, so it is the same contact.
  const customer = existing
    ? await prisma.customer.update({
        where: { id: existing.id },
        data: { passwordHash, firstName: input.firstName, lastName: input.lastName, email: email ?? existing.email, locale: input.locale, ...consent },
      })
    : await prisma.customer.create({
        data: { firstName: input.firstName, lastName: input.lastName, phone, email, passwordHash, locale: input.locale, ...consent },
      });
  await prisma.customerInteraction.create({ data: { customerId: customer.id, type: "SYSTEM", content: "Account registered" } });
  await startSession(customer.id);
  return customer;
}

export async function loginCustomer(login: string, password: string) {
  const ip = await clientIp();
  await enforceRateLimit(`login:${ip}`, 20, 15 * 60);
  const phone = normalizePhone(login);
  const email = login.includes("@") ? login.trim().toLowerCase() : null;
  const c = await prisma.customer.findFirst({ where: email ? { email } : { phone: phone ?? "__none__" } });
  const ok = await verifyPassword(password, c?.passwordHash ?? "$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinva");
  if (!c || !c.passwordHash || !ok) throw Errors.unauthorized();
  await startSession(c.id);
  return c;
}

export async function logoutCustomer() {
  const jar = await cookies();
  const token = jar.get(CUSTOMER_COOKIE)?.value;
  if (token) await prisma.customerSession.deleteMany({ where: { id: hashToken(token) } });
  jar.delete(CUSTOMER_COOKIE);
}
