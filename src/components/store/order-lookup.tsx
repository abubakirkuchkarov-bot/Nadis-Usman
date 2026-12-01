"use client";

import { useActionState } from "react";
import { lookupOrder } from "@/app/[locale]/orders/actions";
import { useStore } from "./store-provider";
import { errorText } from "@/lib/i18n";

export function OrderLookupForm() {
  const { dict, locale } = useStore();
  const [state, action, pending] = useActionState(lookupOrder, undefined);
  return (
    <form action={action} className="mt-5 space-y-3">
      <input type="hidden" name="locale" value={locale} />
      <input name="number" required className="field uppercase" placeholder={dict.orders.lookupNumber} aria-label={dict.orders.lookupNumber} />
      <input name="phone" required type="tel" className="field" placeholder={dict.checkout.phone} aria-label={dict.checkout.phone} />
      {state?.error && <p className="field-error" role="alert">{state.error === "NOT_FOUND" ? dict.orders.notFound : errorText(dict, state.error)}</p>}
      <button className="btn-primary w-full" disabled={pending}>{dict.orders.lookupButton}</button>
    </form>
  );
}
