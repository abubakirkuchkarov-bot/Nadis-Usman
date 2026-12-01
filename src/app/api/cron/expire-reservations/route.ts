import { NextResponse } from "next/server";
import { cronAuthorized } from "@/server/cron";
import { expireReservations } from "@/server/orders/status";

export const maxDuration = 120;

/** Cancels unpaid orders whose reservation expired and returns their stock. Idempotent. */
async function run(req: Request) {
  if (!cronAuthorized(req)) return new NextResponse("Unauthorized", { status: 401 });
  const cancelled = await expireReservations();
  return NextResponse.json({ ok: true, cancelled });
}
export const GET = run;
export const POST = run;
