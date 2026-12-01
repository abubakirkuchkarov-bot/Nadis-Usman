import { requireStaff } from "@/server/auth/staff";
import { hasPermission } from "@/server/permissions";
import { exportRows, rowsToCsv, rowsToXlsx } from "@/server/products-io";
import { audit } from "@/server/audit";
import type { Prisma } from "@/generated/prisma/client";

export async function GET(req: Request) {
  let staff;
  try {
    staff = await requireStaff("products.view");
  } catch {
    return new Response("Forbidden", { status: 403 });
  }
  const sp = new URL(req.url).searchParams;
  const q = sp.get("q")?.trim();
  const status = sp.get("status");
  const where: Prisma.ProductWhereInput = {
    ...(status && ["DRAFT", "ACTIVE", "ARCHIVED"].includes(status) ? { status: status as "ACTIVE" } : {}),
    ...(sp.get("category") ? { categoryId: sp.get("category")! } : {}),
    ...(q ? { OR: [{ sku: { contains: q.toUpperCase() } }, { nameRu: { contains: q, mode: "insensitive" } }] } : {}),
  };
  // Cost price is visible only to staff who can edit products (owner / warehouse).
  const rows = await exportRows(where, hasPermission(staff.role, "products.edit"));
  await audit({ staffId: staff.id, action: "product.export", entity: "Product", data: { count: rows.length } });
  const stamp = new Date().toISOString().slice(0, 10);
  if (sp.get("format") === "csv") {
    return new Response(rowsToCsv(rows), {
      headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="nadisosman-products-${stamp}.csv"`, "cache-control": "no-store" },
    });
  }
  const buf = await rowsToXlsx(rows);
  return new Response(new Uint8Array(buf), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="nadisosman-products-${stamp}.xlsx"`,
      "cache-control": "no-store",
    },
  });
}
