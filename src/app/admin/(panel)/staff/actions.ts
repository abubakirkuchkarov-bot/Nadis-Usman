"use server";

import { tk } from "@/lib/admin-i18n";
import { z } from "zod";
import { adminAction, zf } from "@/server/admin-action";
import { prisma } from "@/server/db";
import { hashPassword, isStrongPassword } from "@/server/auth/tokens";
import { AppError } from "@/server/errors";

const role = z.enum(["OWNER", "MANAGER", "WAREHOUSE", "MARKETER"]);
const pwd = (p: string) => {
  if (!isStrongPassword(p)) throw new AppError(tk("Пароль: минимум 10 символов, буквы и цифры"), 422);
};

export const createStaff = adminAction(
  "staff.edit",
  z.object({ email: z.string().trim().toLowerCase().email(), name: zf.req(80), role, password: z.string().min(1).max(200) }),
  async (i) => {
    pwd(i.password);
    await prisma.staffUser.create({ data: { email: i.email, name: i.name, role: i.role, passwordHash: await hashPassword(i.password) } });
    return { ok: true, message: tk("Сотрудник создан. Передайте пароль лично, не в открытом чате.") };
  },
  { action: "staff.create", entity: "StaffUser" },
);

async function ownersLeft(exceptId: string) {
  return prisma.staffUser.count({ where: { role: "OWNER", isActive: true, id: { not: exceptId } } });
}

export const updateStaff = adminAction(
  "staff.edit",
  z.object({ id: z.string(), name: zf.req(80), role, isActive: zf.bool(), password: zf.str(200) }),
  async (i, me) => {
    const cur = await prisma.staffUser.findUniqueOrThrow({ where: { id: i.id } });
    if (cur.role === "OWNER" && (i.role !== "OWNER" || !i.isActive) && (await ownersLeft(i.id)) === 0) throw new AppError(tk("Должен остаться хотя бы один активный владелец"), 422);
    if (i.id === me.id && !i.isActive) throw new AppError(tk("Нельзя отключить самого себя"), 422);
    if (i.password) pwd(i.password);
    await prisma.$transaction(async (tx) => {
      await tx.staffUser.update({ where: { id: i.id }, data: { name: i.name, role: i.role, isActive: i.isActive, ...(i.password ? { passwordHash: await hashPassword(i.password) } : {}) } });
      // Role / access changes take effect immediately: existing sessions are revoked.
      if (!i.isActive || i.password || i.role !== cur.role) await tx.staffSession.deleteMany({ where: { staffId: i.id } });
    });
    return { ok: true, message: tk("Сохранено") };
  },
  { action: "staff.update", entity: "StaffUser" },
);
