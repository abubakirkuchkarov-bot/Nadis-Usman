import { describe, it, expect } from "vitest";
import { assertSafeTestDatabase } from "../support/test-db-guard";

describe("test database guard", () => {
  const prod = "postgresql://u:p@db.example.com:5432/nadisosman?sslmode=require";
  it("accepts a separate database named as a test database", () => {
    expect(assertSafeTestDatabase("postgresql://u@127.0.0.1:5544/nadisosman_test", prod)).toContain("nadisosman_test");
  });
  it("refuses a missing URL, the app database, or a database not named as a test one", () => {
    expect(() => assertSafeTestDatabase(undefined, prod)).toThrow(/must be set/);
    expect(() => assertSafeTestDatabase(prod, prod)).toThrow(/must differ/);
    expect(() => assertSafeTestDatabase("postgresql://u:p@db.example.com:5432/nadisosman", "postgresql://x@localhost/other")).toThrow(/not named as a test/);
  });
});
