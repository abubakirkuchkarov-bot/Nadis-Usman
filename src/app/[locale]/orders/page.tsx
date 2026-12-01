import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n";
import { getCustomer } from "@/server/auth/customer";
import { prisma } from "@/server/db";
import { formatDate, formatMoney } from "@/lib/format";
import { OrderLookupForm } from "@/components/store/order-lookup";

export async function generateMetadata({ params }: PageProps<"/[locale]/orders">): Promise<Metadata> {
  const { locale } = await params;
  return { title: isLocale(locale) ? getDictionary(locale).orders.title : "Orders", robots: { index: false } };
}

export default async function OrdersPage({ params }: PageProps<"/[locale]/orders">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const d = getDictionary(locale);
  const customer = await getCustomer();
  const orders = customer
    ? await prisma.order.findMany({ where: { customerId: customer.id, placedByAccount: true }, orderBy: { createdAt: "desc" }, include: { _count: { select: { items: true } } }, take: 100 })
    : [];
  return (
    <div className="container-x max-w-4xl py-10 sm:py-14">
      <h1 className="font-display text-4xl font-light">{d.orders.title}</h1>
      {customer ? (
        orders.length ? (
          <ul className="mt-8 divide-y divide-line border-y border-line">
            {orders.map((o) => (
              <li key={o.id}>
                <Link href={`/${locale}/order/${o.publicToken}`} className="grid grid-cols-2 gap-2 py-5 text-sm hover:bg-milk/60 sm:grid-cols-[1.2fr_1fr_1.2fr_1fr_auto] sm:items-center sm:px-3">
                  <span className="font-medium tracking-wide">{o.number}</span>
                  <span className="text-muted">{formatDate(o.createdAt, locale)}</span>
                  <span>{d.status[o.status]}</span>
                  <span>{formatMoney(o.total, locale)}</span>
                  <span className="text-[12px] uppercase tracking-[0.12em] underline">{d.orders.details}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-8 text-muted">{d.orders.empty}</p>
        )
      ) : (
        <p className="mt-4 text-sm">
          <Link href={`/${locale}/account/login?next=/${locale}/orders`} className="link-underline font-medium">{d.account.login}</Link> · <Link href={`/${locale}/account/register`} className="link-underline">{d.account.register}</Link>
        </p>
      )}
      <section className="mt-14 max-w-md">
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em]">{d.orders.lookupTitle}</h2>
        <p className="mt-2 text-sm text-muted">{d.orders.lookupText}</p>
        <OrderLookupForm />
      </section>
    </div>
  );
}
