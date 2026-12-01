"use client";

import { track } from "@/lib/analytics";
import { useState } from "react";
import { apiFetch, useStore } from "./store-provider";
import { errorText } from "@/lib/i18n";

export function NewsletterForm({ dark = false }: { dark?: boolean }) {
  const { dict, locale } = useStore();
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState<string | null>(null);
  if (state === "done") return <p className="text-sm" role="status">{dict.home.newsletterDone}</p>;
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        if (!consent) return setError(dict.errors.REQUIRED);
        setState("busy");
        const r = await apiFetch("/api/newsletter", { method: "POST", body: JSON.stringify({ email, consent: true, locale }) });
        if (r.ok) {
          setState("done");
          track("Lead");
        }
        else {
          setState("idle");
          setError(r.data.error === "INVALID_INPUT" ? dict.errors.INVALID_EMAIL : errorText(dict, r.data.error));
        }
      }}
    >
      <div className="flex">
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={dict.home.newsletterPlaceholder}
          aria-label={dict.home.newsletterPlaceholder}
          className={`field ${dark ? "border-ivory/25 bg-transparent text-ivory placeholder:text-ivory/40 focus:border-ivory" : ""}`}
        />
        <button className={`${dark ? "btn-light" : "btn-primary"} shrink-0`} disabled={state === "busy"}>{dict.home.newsletterButton}</button>
      </div>
      <label className={`flex items-start gap-2 text-[12px] ${dark ? "text-ivory/60" : "text-muted"}`}>
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 accent-current" />
        {dict.home.newsletterConsent}
      </label>
      {error && <p className="text-[13px] text-red-300" role="alert">{error}</p>}
    </form>
  );
}
