import type { APIRequestContext } from "@playwright/test";

/** Picks an in-stock variant from the real Meta feed, so tests never depend on hard-coded stock. */
export async function inStockVariantUrl(request: APIRequestContext, locale = "ru") {
  const csv = await (await request.get(`/api/feeds/meta?locale=${locale}`)).text();
  const line = csv.split("\n").find((l) => l.includes(",in stock,"));
  if (!line) throw new Error("No in-stock variant: run `npm run seed:demo` first");
  const url = line.match(/https?:\/\/[^,]+\/p\/[^,]+/)![0];
  return new URL(url).pathname + new URL(url).search;
}
