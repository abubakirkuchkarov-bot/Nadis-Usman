import { z } from "zod";
import { route, parseJson } from "@/server/api";
import { prisma } from "@/server/db";
import { enforceRateLimit } from "@/server/rate-limit";
import { clientIp } from "@/server/auth/staff";

export const POST = route(async (req) => {
  await enforceRateLimit(`newsletter:${await clientIp()}`, 5, 3600);
  const b = await parseJson(req, z.object({ email: z.string().trim().toLowerCase().email().max(120), consent: z.literal(true), locale: z.enum(["ru", "uz", "en"]) }));
  await prisma.subscriber.upsert({
    where: { email: b.email },
    create: { email: b.email, locale: b.locale },
    update: { unsubscribedAt: null, consentAt: new Date(), locale: b.locale },
  });
  return { ok: true };
});
