"use client";

import { ActionForm } from "@/components/admin/ui";
import { importProducts } from "./actions";

export function ImportForm() {
  return (
    <ActionForm action={importProducts} submit="Импортировать" resetOnSuccess className="mt-3 [&_[role=alert]]:whitespace-pre-line">
      <input type="file" name="file" required accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="a-input" />
    </ActionForm>
  );
}
