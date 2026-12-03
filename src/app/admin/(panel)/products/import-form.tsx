"use client";

import { ActionForm } from "@/components/admin/ui";
import { useT } from "@/components/admin/lang";
import { importProducts } from "./actions";

export function ImportForm() {
  const t = useT();
  return (
    <ActionForm action={importProducts} submit={t("Импортировать")} resetOnSuccess className="mt-4 max-w-xl">
      <input type="file" name="file" required accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="a-input h-auto py-2 file:mr-3 file:border-0 file:bg-milk file:px-3 file:py-1 file:text-[11px] file:uppercase file:tracking-[0.14em]" aria-label={t("Файл .xlsx или .csv")} />
    </ActionForm>
  );
}
