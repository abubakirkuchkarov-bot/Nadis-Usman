import { describe, expect, it } from "vitest";
import { nextProductSku } from "@/lib/sku";

describe("nextProductSku", () => {
  it("continues the code the category already uses", () => {
    const nk = ["NDS-NK-001", "NDS-NK-003", "NDS-NK-002"];
    expect(nextProductSku("nikah", nk, [...nk, "NDS-NM-009"])).toBe("NDS-NK-004");
  });

  it("ignores demo and odd SKUs", () => {
    const sp = ["NDS-DEMO-SP-001", "NDS-SP-001"];
    expect(nextProductSku("sport", sp, sp)).toBe("NDS-SP-002");
  });

  it("makes a free code for an empty category", () => {
    const all = ["NDS-BA-001", "NDS-NK-001"];
    expect(nextProductSku("basic", [], all)).toBe("NDS-BS-001");
    expect(nextProductSku("headwear", [], all)).toBe("NDS-HE-001");
  });

  it("numbers after the highest SKU with that code anywhere in the shop", () => {
    expect(nextProductSku("headwear", [], ["NDS-HE-007"])).toBe("NDS-HD-001");
    expect(nextProductSku("abayas", ["NDS-AB-001"], ["NDS-AB-001", "NDS-AB-012"])).toBe("NDS-AB-013");
  });
});
