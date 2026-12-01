import type { Tx } from "../db";

/**
 * Allocates the next order number for the year inside the caller's transaction.
 * The single-statement upsert takes a row lock on the year's counter, so two
 * concurrent checkouts can never read the same value. If the transaction rolls
 * back, the number is not consumed.
 */
export async function nextOrderNumber(tx: Tx, now = new Date()): Promise<string> {
  const year = Number(new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "Asia/Tashkent" }).format(now));
  const rows = await tx.$queryRaw<{ value: number }[]>`
    INSERT INTO "OrderCounter" ("year", "value") VALUES (${year}, 1)
    ON CONFLICT ("year") DO UPDATE SET "value" = "OrderCounter"."value" + 1
    RETURNING "value"`;
  return formatOrderNumber(year, Number(rows[0].value));
}

export function formatOrderNumber(year: number, seq: number): string {
  return `NDS-${year}-${String(seq).padStart(5, "0")}`;
}
