import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isLocale } from "@/lib/i18n/config";
import { getDictionary, fmt } from "@/lib/i18n";
import { getCustomer } from "@/server/auth/customer";
import { prisma } from "@/server/db";
import { formatDate, formatMoney } from "@/lib/format";
import { LogoutButton } from "@/components/store/auth-forms";
import { accountLinkPayload, botUsername } from "@/server/telegram/link-account";

export async function generateMetadata({ params }: PageProps<"/[locale]/account">): Promise<Metadata> {
  const { locale } = await params;
  return { title: isLocale(locale) ? getDictionary(locale).account.title : "Account", robots: { index: false } };
}

export default async function AccountPage({ params }: PageProps<"/[locale]/account">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const c = await getCustomer();
  if (!c) redirect(`/${locale}/account/login`);
  const d = getDictionary(locale);
  const bot = botUsername();
  const [history, orders] = await Promise.all([
    prisma.loyaltyTransaction.findMany({ where: { customerId: c.id }, orderBy: { createdAt: "desc" }, take: 20 }),
    prisma.order.count({ where: { customerId: c.id, placedByAccount: true } }),
  ]);
  return (
    <div className="container-x max-w-4xl py-10 sm:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{d.account.title}</p>
          <h1 className="mt-2 font-display text-4xl font-light">{fmt(d.account.hello, { name: c.firstName })}</h1>
        </div>
        <LogoutButton />
      </div>
      <div className="mt-10 grid gap-4 sm:grid-cols-3">
        <div className="card p-6">
          <p className="eyebrow">{d.account.bonusBalance}</p>
          <p className="mt-2 font-display text-3xl">{formatMoney(c.bonusBalance, locale)}</p>
        </div>
        <Link href={`/${locale}/orders`} className="card p-6 hover:border-ink">
          <p className="eyebrow">{d.orders.title}</p>
          <p className="mt-2 font-display text-3xl">{orders}</p>
        </Link>
        <Link href={`/${locale}/wishlist`} className="card p-6 hover:border-ink">
          <p className="eyebrow">{d.wishlist.title}</p>
          <p className="mt-2 font-display text-3xl">♡</p>
        </Link>
      </div>
      {bot && (
        <section className="card mt-6 flex flex-wrap items-center justify-between gap-4 p-6">
          <div>
            <p className="eyebrow">{d.account.telegramTitle}</p>
            <p className="mt-2 text-sm text-muted">{c.telegramChatId ? d.account.telegramConnected : d.account.telegramText}</p>
          </div>
          {!c.telegramChatId && (
            <a href={`https://t.me/${bot}?start=${accountLinkPayload(c.id)}`} target="_blank" rel="noopener noreferrer" className="btn-outline">{d.account.telegramConnect}</a>
          )}
        </section>
      )}
      <section className="mt-10 grid gap-8 md:grid-cols-2">
        <div>
          <h2 className="mb-4 text-[13px] font-semibold uppercase tracking-[0.14em]">{d.account.profile}</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex gap-2"><dt className="text-muted">{d.checkout.firstName}:</dt><dd>{c.firstName} {c.lastName}</dd></div>
            <div className="flex gap-2"><dt className="text-muted">{d.checkout.phone}:</dt><dd>{c.phone}</dd></div>
            {c.email && <div className="flex gap-2"><dt className="text-muted">E-mail:</dt><dd>{c.email}</dd></div>}
          </dl>
        </div>
        <div>
          <h2 className="mb-4 text-[13px] font-semibold uppercase tracking-[0.14em]">{d.account.bonusHistory}</h2>
          {history.length ? (
            <ul className="divide-y divide-line text-sm">
              {history.map((h) => (
                <li key={h.id} className="flex justify-between py-2">
                  <span className="text-muted">{formatDate(h.createdAt, locale)} · {h.note}</span>
                  <span className={h.amount > 0 ? "text-ok" : ""}>{h.amount > 0 ? "+" : ""}{h.amount}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">{d.common.empty}</p>
          )}
        </div>
      </section>
    </div>
  );
}
