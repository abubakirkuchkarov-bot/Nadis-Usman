import { prisma, type Tx } from "./db";
import type { Prisma } from "@/generated/prisma/client";

export async function audit(
  params: { staffId?: string | null; action: string; entity: string; entityId?: string | null; data?: unknown; ip?: string | null },
  db: Tx | typeof prisma = prisma,
) {
  await db.auditLog.create({
    data: {
      staffId: params.staffId ?? null,
      action: params.action,
      entity: params.entity,
      entityId: params.entityId ?? null,
      data: (params.data ?? undefined) as Prisma.InputJsonValue | undefined,
      ip: params.ip ?? null,
    },
  });
}
