import { NextResponse } from "next/server";
import { cronAuthorized } from "@/server/cron";
import { processAbandonedCarts } from "@/server/marketing";
import { getSetting } from "@/server/settings";

export const maxDuration = 120;

/** Each cart is reported once (abandonedNotifiedAt), so repeated runs are harmless. */
async function run(req: Request) {
  if (!cronAuthorized(req)) return new NextResponse("Unauthorized", { status: 401 });
  const r = await processAbandonedCarts(await getSetting("marketing.abandonedCartHours"));
  return NextResponse.json({ ok: true, ...r });
}
export const GET = run;
export const POST = run;
