import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale, tr } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n";
import { activeShippingCountries } from "@/server/shipping";
import { getCustomer } from "@/server/auth/customer";
import { prisma } from "@/server/db";
import { getSetting } from "@/server/settings";
import { CheckoutForm, type CheckoutCountry } from "@/components/store/checkout-form";

export async function generateMetadata({ params }: PageProps<"/[locale]/checkout">): Promise<Metadata> {
  const { locale } = await params;
  return { title: isLocale(locale) ? getDictionary(locale).checkout.title : "Checkout", robots: { index: false } };
}

export default async function CheckoutPage({ params }: PageProps<"/[locale]/checkout">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [countries, customer, maxRedeemPercent, loyaltyEnabled] = await Promise.all([
    activeShippingCountries(),
    getCustomer(),
    getSetting("loyalty.maxRedeemPercent"),
    getSetting("loyalty.enabled"),
  ]);
  const address = customer ? await prisma.address.findFirst({ where: { customerId: customer.id }, orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] }) : null;
  const list: CheckoutCountry[] = countries.map((c) => ({
    code: c.code,
    name: tr(c, "name", locale),
    phoneCode: c.phoneCode,
    requiresPostalCode: c.requiresPostalCode,
    regions: c.regions.map((r) => ({ value: r.nameRu, label: tr(r, "name", locale) })),
  }));
  return (
    <CheckoutForm
      countries={list}
      customer={
        customer
          ? {
              firstName: customer.firstName,
              lastName: customer.lastName,
              phone: customer.phone ?? "",
              email: customer.email ?? "",
              bonusBalance: loyaltyEnabled ? customer.bonusBalance : 0,
              address: address ? { country: address.country, region: address.region, city: address.city, district: address.district, street: address.street, house: address.house, apartment: address.apartment, postalCode: address.postalCode, landmark: address.landmark } : null,
            }
          : null
      }
      maxRedeemPercent={maxRedeemPercent}
    />
  );
}
