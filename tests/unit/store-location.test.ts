import { describe, it, expect } from "vitest";
import { openState, parseHours, parsePoint, readLocation } from "@/lib/store-location";

describe("parsePoint", () => {
  const P = { lat: 41.311, lon: 69.279 };
  it.each([
    ["plain text", "41.311, 69.279"],
    ["Yandex centre", "https://yandex.uz/maps/10335/tashkent/?ll=69.279%2C41.311&z=16"],
    ["Yandex marked point wins", "https://yandex.ru/maps/?ll=60.1%2C40.2&whatshere%5Bpoint%5D=69.279%2C41.311"],
    ["Google place wins over view", "https://www.google.com/maps/place/X/@40.1,60.2,17z/data=!3d41.311!4d69.279"],
    ["Google query", "https://maps.google.com/?q=41.311,69.279"],
  ])("%s", (_, s) => expect(parsePoint(s)).toEqual(P));
  it.each(["", "Ташкент", "https://yandex.uz/maps/-/CDabc", "141.3, 69.2"])("rejects %j", (s) => expect(parsePoint(s)).toBeNull());
});

describe("parseHours", () => {
  it("normalises and rejects", () => {
    expect(parseHours("10-22")).toBe("10:00–22:00");
    expect(parseHours(" 9:30 — 18:00 ")).toBe("09:30–18:00");
    expect(parseHours("")).toBe("");
    for (const s of ["22-10", "10:70-22", "10-25", "весь день"]) expect(parseHours(s)).toBeNull();
  });
});

describe("openState (Tashkent time)", () => {
  const hours = ["", ...Array(6).fill("10:00–22:00")];
  it("opens and closes on the minute", () => {
    // 2026-12-12 is a Saturday; Tashkent = UTC+5.
    expect(openState(hours, new Date("2026-12-12T04:59:00Z"))).toEqual({ today: 5, open: false });
    expect(openState(hours, new Date("2026-12-12T05:00:00Z"))).toEqual({ today: 5, open: true });
    expect(openState(hours, new Date("2026-12-12T17:00:00Z"))).toEqual({ today: 5, open: false });
  });
  it("uses the Tashkent day, not the UTC one", () => {
    expect(openState(hours, new Date("2026-12-13T20:00:00Z"))).toEqual({ today: 0, open: false });
  });
});

it("readLocation ignores broken data", () => {
  for (const v of ["", "{", "{}", 5, null]) expect(readLocation(v)).toBeNull();
});
