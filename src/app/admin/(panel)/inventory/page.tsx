import Link from "next/link";
import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { hasPermission } from "@/server/permissions";
import { formatDate } from "@/lib/format";
import { PageTitle, Empty, Pager } from "@/components/admin/parts";
import { ActionForm, Submit } from "@/components/admin/ui";
import type { Prisma } from "@/generated/prisma/client";
import { adjustStock } from "./actions";

export const metadata = { title: "Склад" };
const PER = 50;
const REASON = { RESTOCK: "Поступление", ORDER: "Заказ", CANCEL: "Отмена заказа", ADJUSTMENT: "Корректировка", RETURN: "Возврат", IMPORT: "Импорт" } as const;

export default async function InventoryAdmin({ searchParams }: PageProps<"/admin/inventory">) {
  const staff = await requireStaffPage("inventory.view");
  const canEdit = hasPermission(staff.role, "inventory.edit");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const filter = sp.filter === "out" || sp.filter === "low" ? sp.filter : "";
  const page = Math.max(1, Number(sp.page) || 1);
  const where: Prisma.ProductVariantWhereInput = {
    product: { status: { not: "ARCHIVED" } },
    ...(filter === "out" ? { stock: 0, isActive: true } : filter === "low" ? { stock: { gt: 0, lte: 2 }, isActive: true } : {}),
    ...(q ? { OR: [{ sku: { contains: q.toUpperCase() } }, { product: { nameRu: { contains: q, mode: "insensitive" } } }] } : {}),
  };
  const [variants, total, movements, totals] = await Promise.all([
    prisma.productVariant.findMany({
      where, include: { product: { select: { id: true, nameRu: true } }, color: true, size: true, _count: { select: { stockAlerts: { where: { notifiedAt: null } } } } },
      orderBy: [{ stock: "asc" }, { sku: "asc" }], skip: (page - 1) * PER, take: PER,
    }),
    prisma.productVariant.count({ where }),
    prisma.inventoryMovement.findMany({ orderBy: { createdAt: "desc" }, take: 30, include: { variant: { select: { sku: true } }, staff: { select: { name: true } } } }),
    prisma.productVariant.aggregate({ where: { isActive: true, product: { status: "ACTIVE" } }, _sum: { stock: true }, _count: true }),
  ]);
  const params = new URLSearchParams({ ...(q ? { q } : {}), ...(filter ? { filter } : {}) });
  return (
    <>
      <PageTitle title="Склад" subtitle={`Активных вариантов: ${totals._count} · единиц на складе: ${totals._sum.stock ?? 0}`} />
      <form className="mb-4 flex flex-wrap gap-2" action="/admin/inventory">
        <input name="q" defaultValue={q} placeholder="SKU или название" className="a-input w-64" />
        <select name="filter" defaultValue={filter} className="a-input w-48">
          <option value="">Все</option>
          <option value="out">Нет в наличии</option>
          <option value="low">Мало (1–2 шт.)</option>
        </select>
        <button className="a-btn-ghost">Показать</button>
      </form>
      {variants.length ? (
        <div className="a-card overflow-x-auto p-0">
          <table className="a-table">
            <thead><tr><th>SKU</th><th>Товар</th><th>Цвет / размер</th><th>Остаток</th><th>Ждут</th>{canEdit && <th>Изменить</th>}</tr></thead>
            <tbody>
              {variants.map((v) => (
                <tr key={v.id} className={v.isActive ? "" : "opacity-50"}>
                  <td className="font-mono text-xs">{v.sku}</td>
                  <td><Link href={`/admin/products/${v.product.id}`} className="hover:underline">{v.product.nameRu}</Link></td>
                  <td>{v.color.nameRu} / {v.size.code}</td>
                  <td className={`font-medium tabular-nums ${v.stock === 0 ? "text-sale" : v.stock <= 2 ? "text-warn" : ""}`}>{v.stock}</td>
                  <td className="text-xs text-muted">{v._count.stockAlerts || ""}</td>
                  {canEdit && (
                    <td>
                      <ActionForm action={adjustStock} className="flex flex-wrap items-center gap-1">
                        <input type="hidden" name="variantId" value={v.id} />
                        <select name="mode" className="a-input h-8 w-28 py-0 text-xs" aria-label="Операция">
                          <option value="add">+ Приход</option>
                          <option value="sub">− Списание</option>
                          <option value="set">= Инвентаризация</option>
                        </select>
                        <input name="qty" type="number" min={0} required className="a-input h-8 w-20 text-xs" aria-label="Количество" />
                        <input name="note" placeholder="Комментарий" className="a-input h-8 w-36 text-xs" aria-label="Комментарий" />
                        <Submit label="OK" className="h-8 px-3 text-xs" />
                      </ActionForm>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty text="Нет вариантов по фильтру." />}
      <Pager page={page} pages={Math.ceil(total / PER)} base={`/admin/inventory?${params}`} />

      <section className="a-card mt-8 overflow-x-auto">
        <h2 className="mb-3 text-sm font-semibold">Последние движения</h2>
        {movements.length ? (
          <table className="a-table">
            <thead><tr><th>Дата</th><th>SKU</th><th>Причина</th><th>Изм.</th><th>Стало</th><th>Кто</th><th>Комментарий</th></tr></thead>
            <tbody>
              {movements.map((m) => (
                <tr key={m.id}>
                  <td className="text-muted">{formatDate(m.createdAt, "ru", true)}</td>
                  <td className="font-mono text-xs">{m.variant.sku}</td>
                  <td>{REASON[m.reason]}</td>
                  <td className={`tabular-nums ${m.delta > 0 ? "text-ok" : "text-sale"}`}>{m.delta > 0 ? `+${m.delta}` : m.delta}</td>
                  <td className="tabular-nums">{m.stockAfter}</td>
                  <td className="text-muted">{m.staff?.name ?? (m.orderId ? "система" : "—")}</td>
                  <td className="text-xs text-muted">{m.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <Empty text="Движений пока нет." />}
      </section>
    </>
  );
}
