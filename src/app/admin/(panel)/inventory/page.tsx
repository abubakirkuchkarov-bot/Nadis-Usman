import Link from "next/link";
import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { hasPermission } from "@/server/permissions";
import { getAdminLang, adminTitle } from "@/server/admin-lang";
import { makeT, tk } from "@/lib/admin-i18n";
import { formatDate } from "@/lib/format";
import { PageTitle, Empty, Pager, Tabs, Stats } from "@/components/admin/parts";
import { ActionForm, Submit } from "@/components/admin/ui";
import type { Prisma } from "@/generated/prisma/client";
import { adjustStock } from "./actions";

export const generateMetadata = adminTitle("Склад");
const PER = 50;
const REASON = { RESTOCK: tk("Поступление"), ORDER: tk("Заказ"), CANCEL: tk("Отмена заказа"), ADJUSTMENT: tk("Корректировка"), RETURN: tk("Возврат"), IMPORT: tk("Импорт") } as const;

export default async function InventoryAdmin({ searchParams }: PageProps<"/admin/inventory">) {
  const staff = await requireStaffPage("inventory.view");
  const lang = await getAdminLang();
  const t = makeT(lang);
  const canEdit = hasPermission(staff.role, "inventory.edit");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const filter = sp.filter === "out" || sp.filter === "low" ? sp.filter : "";
  const page = Math.max(1, Number(sp.page) || 1);
  const base: Prisma.ProductVariantWhereInput = { product: { status: { not: "ARCHIVED" } } };
  const OUT: Prisma.ProductVariantWhereInput = { stock: 0, isActive: true };
  const LOW: Prisma.ProductVariantWhereInput = { stock: { gt: 0, lte: 2 }, isActive: true };
  const where: Prisma.ProductVariantWhereInput = {
    ...base,
    ...(filter === "out" ? OUT : filter === "low" ? LOW : {}),
    ...(q ? { OR: [{ sku: { contains: q.toUpperCase() } }, { product: { nameRu: { contains: q, mode: "insensitive" } } }, { product: { nameUz: { contains: q, mode: "insensitive" } } }] } : {}),
  };
  const [variants, total, movements, totals, outCount, lowCount, allCount] = await Promise.all([
    prisma.productVariant.findMany({
      where, include: { product: { select: { id: true, nameRu: true, nameUz: true } }, color: true, size: true, _count: { select: { stockAlerts: { where: { notifiedAt: null } } } } },
      orderBy: [{ stock: "asc" }, { sku: "asc" }], skip: (page - 1) * PER, take: PER,
    }),
    prisma.productVariant.count({ where }),
    prisma.inventoryMovement.findMany({ orderBy: { createdAt: "desc" }, take: 30, include: { variant: { select: { sku: true } }, staff: { select: { name: true } } } }),
    prisma.productVariant.aggregate({ where: { isActive: true, product: { status: "ACTIVE" } }, _sum: { stock: true }, _count: true }),
    prisma.productVariant.count({ where: { ...base, ...OUT } }),
    prisma.productVariant.count({ where: { ...base, ...LOW } }),
    prisma.productVariant.count({ where: base }),
  ]);
  const name = (x: { nameRu: string; nameUz: string }) => (lang === "uz" && x.nameUz) || x.nameRu;
  const params = new URLSearchParams({ ...(q ? { q } : {}), ...(filter ? { filter } : {}) });
  const tab = (f: string) => `/admin/inventory?${new URLSearchParams({ ...(q ? { q } : {}), ...(f ? { filter: f } : {}) })}`;
  return (
    <>
      <PageTitle eyebrow={t("Каталог")} title={t("Склад")} subtitle={t("Остатки по каждому варианту. Приход, списание и инвентаризация записываются в журнал движений.")} />
      <Stats
        items={[
          { label: t("Активных вариантов"), value: totals._count },
          { label: t("Единиц на складе"), value: totals._sum.stock ?? 0 },
          { label: t("Нет в наличии"), value: <span className={outCount ? "text-sale" : ""}>{outCount}</span> },
          { label: t("Мало (1–2 шт.)"), value: <span className={lowCount ? "text-warn" : ""}>{lowCount}</span> },
        ]}
      />
      <Tabs
        label={t("Фильтр")}
        items={[
          { href: tab(""), label: t("Все"), count: allCount, active: !filter },
          { href: tab("out"), label: t("Нет в наличии"), count: outCount, active: filter === "out" },
          { href: tab("low"), label: t("Мало (1–2 шт.)"), count: lowCount, active: filter === "low" },
        ]}
      />
      <form className="mb-6 flex max-w-xl gap-2" action="/admin/inventory" role="search">
        {filter && <input type="hidden" name="filter" value={filter} />}
        <input name="q" defaultValue={q} placeholder={t("SKU или название")} aria-label={t("SKU или название")} className="a-input" />
        <button className="a-btn-ghost shrink-0">{t("Найти")}</button>
      </form>
      {variants.length ? (
        <div className="a-card overflow-x-auto p-0 pt-4">
          <table className="a-table">
            <thead><tr><th>SKU</th><th>{t("Товар")}</th><th>{t("Цвет / размер")}</th><th>{t("Остаток")}</th><th>{t("Ждут")}</th>{canEdit && <th>{t("Изменить остаток")}</th>}</tr></thead>
            <tbody>
              {variants.map((v) => (
                <tr key={v.id} className={v.isActive ? "" : "opacity-50"}>
                  <td className="font-mono text-xs">{v.sku}</td>
                  <td><Link href={`/admin/products/${v.product.id}`} className="underline-offset-4 hover:underline">{name(v.product)}</Link></td>
                  <td className="whitespace-nowrap">{name(v.color)} / {v.size.code}</td>
                  <td className={`font-medium tabular-nums ${v.stock === 0 ? "text-sale" : v.stock <= 2 ? "text-warn" : ""}`}>{v.stock}</td>
                  <td className="text-xs text-muted" title={v._count.stockAlerts ? t("Подписки «Сообщить о поступлении»") : undefined}>{v._count.stockAlerts || ""}</td>
                  {canEdit && (
                    <td>
                      <ActionForm action={adjustStock} className="flex flex-wrap items-center gap-1.5">
                        <input type="hidden" name="variantId" value={v.id} />
                        <select name="mode" className="a-input h-9 w-40 text-xs" aria-label={t("Операция")}>
                          <option value="add">+ {t("Приход")}</option>
                          <option value="sub">− {t("Списание")}</option>
                          <option value="set">= {t("Инвентаризация")}</option>
                        </select>
                        <input name="qty" type="number" min={0} required className="a-input h-9 w-20 text-xs" aria-label={t("Количество")} placeholder={t("Кол-во")} />
                        <input name="note" placeholder={t("Комментарий")} className="a-input h-9 w-40 text-xs" aria-label={t("Комментарий")} />
                        <Submit label="OK" className="h-9 px-3" />
                      </ActionForm>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty text={t("Нет вариантов по фильтру.")} />}
      <Pager page={page} pages={Math.ceil(total / PER)} base={`/admin/inventory?${params}`} />

      <section className="a-card mt-10 overflow-x-auto">
        <h2 className="a-h2 mb-4">{t("Последние движения")}</h2>
        {movements.length ? (
          <table className="a-table">
            <thead><tr><th>{t("Дата")}</th><th>SKU</th><th>{t("Причина")}</th><th>{t("Изм.")}</th><th>{t("Стало")}</th><th>{t("Кто")}</th><th>{t("Комментарий")}</th></tr></thead>
            <tbody>
              {movements.map((m) => (
                <tr key={m.id}>
                  <td className="whitespace-nowrap text-muted">{formatDate(m.createdAt, lang, true)}</td>
                  <td className="font-mono text-xs">{m.variant.sku}</td>
                  <td>{t(REASON[m.reason])}</td>
                  <td className={`tabular-nums ${m.delta > 0 ? "text-ok" : "text-sale"}`}>{m.delta > 0 ? `+${m.delta}` : m.delta}</td>
                  <td className="tabular-nums">{m.stockAfter}</td>
                  <td className="text-muted">{m.staff?.name ?? (m.orderId ? t("система") : "—")}</td>
                  <td className="text-xs text-muted">{m.note ? t(m.note) : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <Empty text={t("Движений пока нет.")} />}
      </section>
    </>
  );
}
