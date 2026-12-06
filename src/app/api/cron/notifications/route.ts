import { NextResponse } from "next/server";
import { cronAuthorized } from "@/server/cron";
import { flushNotifications } from "@/server/notifications";

export const maxDuration = 120;

/**
 * Safety net for Telegram notifications: turns any unprocessed order events into messages
 * and retries messages that failed earlier (Telegram down, network, 429). Idempotent.
 */
async function run(req: Request) {
  if (!cronAuthorized(req)) return new NextResponse("Unauthorized", { status: 401 });
  const result = await flushNotifications();
  return NextResponse.json({ ok: result !== null, ...result });
}
export const GET = run;
export const POST = run;
