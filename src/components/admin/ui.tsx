"use client";

import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import type { ActionResult } from "@/server/admin-action";
import { useT } from "./lang";

type Action = (prev: ActionResult, fd: FormData) => Promise<ActionResult>;

/** Form bound to an admin server action, with pending state and result message. */
export function ActionForm({
  action,
  children,
  className = "",
  submit,
  confirm,
  resetOnSuccess = false,
  inline = false,
  danger = false,
  id,
}: {
  action: Action;
  children?: React.ReactNode;
  className?: string;
  submit?: string;
  confirm?: string;
  resetOnSuccess?: boolean;
  inline?: boolean;
  danger?: boolean;
  id?: string;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();
  useEffect(() => {
    if (state?.ok) {
      if (resetOnSuccess) ref.current?.reset();
      if (state.redirect) router.push(state.redirect);
      else router.refresh();
    }
  }, [state, resetOnSuccess, router]);
  return (
    <form
      ref={ref}
      id={id}
      action={formAction}
      className={className}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {children}
      {submit && (
        <div className={inline ? "inline-flex items-center gap-3" : "mt-4 flex flex-wrap items-center gap-3"}>
          <Submit label={submit} danger={danger} />
          <Result state={state} />
        </div>
      )}
      {!submit && <Result state={state} />}
    </form>
  );
}

export function Submit({ label, danger = false, className = "" }: { label: string; danger?: boolean; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button className={`${danger ? "a-btn-danger" : "a-btn"} ${className}`} disabled={pending}>
      {pending ? "…" : label}
    </button>
  );
}

function Result({ state }: { state: ActionResult }) {
  const t = useT();
  if (!state) return null;
  return state.ok ? (
    <span className="whitespace-pre-line text-[13px] text-ok" role="status">✓ {state.message ?? t("Готово")}</span>
  ) : (
    <span className="whitespace-pre-line text-[13px] text-sale" role="alert">{state.error}</span>
  );
}
