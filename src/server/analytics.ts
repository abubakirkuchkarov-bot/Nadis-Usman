import "server-only";
import { prisma } from "./db";
import { PAID_STATUSES } from "@/lib/order-status";

/** All figures come from real orders. Revenue counts only staff-confirmed payments. */
export async function dashboardStats(days: number) {
  const since = new Date(Date.now() - days * 86400_000);
  const day = new Date(Date.now() - 86400_000);
  const [revenueAll, revenuePeriod, ordersPeriod, newOrders, awaiting, underReview, confirmedPayments, cancelled, totalOrders] = await Promise.all([
    prisma.order.aggregate({ where: { status: { in: PAID_STATUSES } }, _sum: { total: true } }),
    prisma.order.aggregate({ where: { status: { in: PAID_STATUSES }, paidAt: { gte: since } }, _sum: { total: true }, _count: true }),
    prisma.order.count({ where: { createdAt: { gte: since } } }),
    prisma.order.count({ where: { createdAt: { gte: day } } }),
    prisma.order.count({ where: { status: "AWAITING_PAYMENT" } }),
    prisma.order.count({ where: { status: "PAYMENT_UNDER_REVIEW" } }),
    prisma.payment.count({ where: { status: "CONFIRMED", confirmedAt: { gte: since } } }),
    prisma.order.count({ where: { status: "CANCELLED", cancelledAt: { gte: since } } }),
    prisma.order.count(),
  ]);
  return {
    revenueAll: revenueAll._sum.total ?? 0,
    revenuePeriod: revenuePeriod._sum.total ?? 0,
    paidOrdersPeriod: revenuePeriod._count,
    ordersPeriod,
    newOrders,
    awaiting,
    underReview,
    confirmedPayments,
    cancelled,
    totalOrders,
    avgOrder: revenuePeriod._count ? Math.round((revenuePeriod._sum.total ?? 0) / revenuePeriod._count) : 0,
  };
}

export async function salesByDay(days: number) {
  const rows = await prisma.$queryRaw<{ day: Date; revenue: bigint; orders: bigint }[]>`
    SELECT date_trunc('day', "paidAt" AT TIME ZONE 'Asia/Tashkent') AS day,
           COALESCE(SUM("total"), 0) AS revenue, COUNT(*) AS orders
    FROM "Order"
    WHERE "paidAt" >= now() - make_interval(days => ${days})
      AND "status" IN ('PAYMENT_CONFIRMED','PROCESSING','PACKED','SHIPPED','DELIVERED')
    GROUP BY 1 ORDER BY 1`;
  const map = new Map(rows.map((r) => [r.day.toISOString().slice(0, 10), { revenue: Number(r.revenue), orders: Number(r.orders) }]));
  const out: { day: string; revenue: number; orders: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400_000 + 5 * 3600_000).toISOString().slice(0, 10);
    out.push({ day: d, ...(map.get(d) ?? { revenue: 0, orders: 0 }) });
  }
  return out;
}

export async function topProducts(days: number, take = 10) {
  const rows = await prisma.$queryRaw<{ productId: string; productSku: string; name: string; units: bigint; revenue: bigint; cost: bigint | null }[]>`
    SELECT i."productId", i."productSku", MAX(i."nameRu") AS name, SUM(i."quantity") AS units, SUM(i."lineTotal") AS revenue,
           SUM(COALESCE(i."costPrice", 0) * i."quantity") AS cost
    FROM "OrderItem" i JOIN "Order" o ON o."id" = i."orderId"
    WHERE o."paidAt" >= now() - make_interval(days => ${days})
      AND o."status" IN ('PAYMENT_CONFIRMED','PROCESSING','PACKED','SHIPPED','DELIVERED')
    GROUP BY i."productId", i."productSku" ORDER BY units DESC LIMIT ${take}`;
  return rows.map((r) => ({ ...r, units: Number(r.units), revenue: Number(r.revenue), cost: Number(r.cost ?? 0) }));
}

export async function utmReport(days: number) {
  const rows = await prisma.$queryRaw<{ source: string | null; medium: string | null; campaign: string | null; orders: bigint; paid: bigint; revenue: bigint }[]>`
    SELECT "utmSource" AS source, "utmMedium" AS medium, "utmCampaign" AS campaign, COUNT(*) AS orders,
           COUNT(*) FILTER (WHERE "status" IN ('PAYMENT_CONFIRMED','PROCESSING','PACKED','SHIPPED','DELIVERED')) AS paid,
           COALESCE(SUM("total") FILTER (WHERE "status" IN ('PAYMENT_CONFIRMED','PROCESSING','PACKED','SHIPPED','DELIVERED')), 0) AS revenue
    FROM "Order" WHERE "createdAt" >= now() - make_interval(days => ${days})
    GROUP BY 1, 2, 3 ORDER BY revenue DESC LIMIT 50`;
  return rows.map((r) => ({ ...r, orders: Number(r.orders), paid: Number(r.paid), revenue: Number(r.revenue) }));
}

export async function statusBreakdown() {
  const rows = await prisma.order.groupBy({ by: ["status"], _count: true });
  return rows.map((r) => ({ status: r.status, count: r._count }));
}
