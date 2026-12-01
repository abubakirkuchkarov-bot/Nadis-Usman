"use client";

import Script from "next/script";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { useStore } from "./store-provider";

const KEY = "nds_consent"; // "all" | "necessary"
const EVT = "nds-consent";
const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb);
  window.addEventListener(EVT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVT, cb);
  };
};
const read = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};

/**
 * GA4 and Meta Pixel are loaded only after the visitor allows analytics cookies.
 * If neither is configured, no banner is shown at all.
 */
export function Analytics({ ga, pixel }: { ga?: string; pixel?: string }) {
  const { dict, locale } = useStore();
  // undefined on the server / first paint, so the banner never causes a hydration mismatch.
  const consent = useSyncExternalStore(subscribe, read, () => undefined);
  const pathname = usePathname();
  const first = useRef(true);

  // SPA navigations: Pixel needs an explicit PageView (GA4 enhanced measurement tracks history changes itself).
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    window.fbq?.("track", "PageView");
  }, [pathname]);

  if (!ga && !pixel) return null;
  const choose = (v: "all" | "necessary") => {
    try { localStorage.setItem(KEY, v); } catch {}
    window.dispatchEvent(new Event(EVT));
  };

  return (
    <>
      {consent === "all" && ga && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${ga}`} strategy="afterInteractive" />
          <Script id="ga4" strategy="afterInteractive">{`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}window.gtag=gtag;gtag('js',new Date());gtag('config',${JSON.stringify(ga)});`}</Script>
        </>
      )}
      {consent === "all" && pixel && (
        <Script id="meta-pixel" strategy="afterInteractive">{`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init',${JSON.stringify(pixel)});fbq('track','PageView');`}</Script>
      )}
      {consent === null && (
        <div role="dialog" aria-live="polite" aria-label="Cookie" className="fixed inset-x-3 bottom-3 z-[80] mx-auto max-w-2xl rounded-lg border border-line bg-ivory p-4 shadow-lg md:flex md:items-center md:gap-4">
          <p className="text-sm">
            {dict.consent.text} <Link href={`/${locale}/pages/privacy`} className="underline">{dict.consent.more}</Link>
          </p>
          <div className="mt-3 flex shrink-0 gap-2 md:mt-0">
            <button className="btn-outline min-h-10 px-4 text-xs" onClick={() => choose("necessary")}>{dict.consent.necessary}</button>
            <button className="btn-primary min-h-10 px-4 text-xs" onClick={() => choose("all")}>{dict.consent.accept}</button>
          </div>
        </div>
      )}
    </>
  );
}
