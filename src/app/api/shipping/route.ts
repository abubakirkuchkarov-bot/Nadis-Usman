import { route } from "@/server/api";
import { resolveShipping } from "@/server/shipping";
import { computeShipping } from "@/lib/pricing";

export const GET = route(async (req) => {
  const p = new URL(req.url).searchParams;
  const s = await resolveShipping((p.get("country") ?? "").toUpperCase(), p.get("region") ?? "");
  if (!s) return { available: false };
  const amount = Number(p.get("amount") ?? 0) || 0;
  return { available: true, cost: computeShipping(s, amount), freeFrom: s.freeFrom, etaMinDays: s.etaMinDays, etaMaxDays: s.etaMaxDays, requiresPostalCode: s.requiresPostalCode };
});
