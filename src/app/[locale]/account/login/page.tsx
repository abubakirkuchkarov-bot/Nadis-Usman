import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { isLocale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n";
import { getCustomer } from "@/server/auth/customer";
import { LoginForm } from "@/components/store/auth-forms";

export async function generateMetadata({ params }: PageProps<"/[locale]/account/login">): Promise<Metadata> {
  const { locale } = await params;
  return { title: isLocale(locale) ? getDictionary(locale).account.login : "Account", robots: { index: false } };
}

export default async function Page({ params }: PageProps<"/[locale]/account/login">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  if (await getCustomer()) redirect(`/${locale}/account`);
  const d = getDictionary(locale);
  return (
    <div className="container-x max-w-md py-14">
      <h1 className="mb-8 text-center font-display text-4xl font-light">{d.account.login}</h1>
      <Suspense>
        <LoginForm />
      </Suspense>
    </div>
  );
}
