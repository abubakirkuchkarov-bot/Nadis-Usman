"use client";

import { useEffect, useRef, useState } from "react";
import { IconTelegram } from "../ui/icons";
import { track } from "@/lib/analytics";

type Purchase = { orderId: string; value: number; items: { id: string; name: string; price: number; quantity: number }[] } | null;

export function OrderPayActions({ url, message, label, copyLabel, copiedLabel, purchase }: { url: string; message: string; label: string; copyLabel: string; copiedLabel: string; purchase: Purchase }) {
  const [copied, setCopied] = useState(false);
  const sent = useRef(false);
  useEffect(() => {
    if (!purchase || sent.current) return;
    const key = `nds_purchase_${purchase.orderId}`;
    if (sessionStorage.getItem(key)) return;
    sent.current = true;
    sessionStorage.setItem(key, "1");
    track("Purchase", { orderId: purchase.orderId, value: purchase.value, items: purchase.items });
  }, [purchase]);
  return (
    <div className="space-y-3">
      <a href={url} target="_blank" rel="noopener noreferrer" className="btn w-full bg-[#229ED9] text-white hover:bg-[#1c8bbf]" data-testid="pay-telegram">
        <IconTelegram /> {label}
      </a>
      <button
        type="button"
        className="btn-outline w-full"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(message);
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
          } catch {
            /* clipboard not available */
          }
        }}
      >
        {copied ? copiedLabel : copyLabel}
      </button>
    </div>
  );
}
