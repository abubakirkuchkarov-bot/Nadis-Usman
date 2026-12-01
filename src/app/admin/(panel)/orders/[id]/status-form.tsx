"use client";

import { useState } from "react";
import { ActionForm } from "@/components/admin/ui";
import { changeStatus } from "../actions";

const METHODS = [
  ["VISA", "Visa"],
  ["CARD", "Другая банковская карта"],
  ["BANK_TRANSFER", "Банковский перевод"],
  ["CASH", "Наличные (при доставке)"],
  ["OTHER", "Другое"],
];

export function StatusForm({ id, options, total, paidStatus }: { id: string; options: { value: string; label: string }[]; total: number; paidStatus: boolean }) {
  const [to, setTo] = useState(options[0]?.value ?? "");
  const dangerous = to === "CANCELLED" || to === "REFUNDED";
  return (
    <ActionForm
      action={changeStatus}
      submit="Применить"
      danger={dangerous}
      confirm={to === "PAYMENT_CONFIRMED" ? "Подтвердить, что деньги фактически поступили?" : dangerous ? "Изменение необратимо. Продолжить?" : undefined}
    >
      <input type="hidden" name="id" value={id} />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="a-label">Новый статус</span>
          <select name="to" className="a-input" value={to} onChange={(e) => setTo(e.target.value)}>
            {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="a-label">Комментарий</span>
          <input name="note" className="a-input" maxLength={500} />
        </label>
        {to === "PAYMENT_CONFIRMED" && (
          <>
            <label className="block">
              <span className="a-label">Способ оплаты *</span>
              <select name="method" className="a-input" required defaultValue="">
                <option value="" disabled>Выберите</option>
                {METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="a-label">Фактически получено, сум *</span>
              <input name="amount" type="number" min={1} required defaultValue={total} className="a-input" />
            </label>
            <label className="block sm:col-span-2">
              <span className="a-label">Номер транзакции / чека</span>
              <input name="reference" className="a-input" maxLength={100} />
            </label>
          </>
        )}
        {to === "SHIPPED" && (
          <>
            <label className="block"><span className="a-label">Трек-номер</span><input name="trackingNumber" className="a-input" /></label>
            <label className="block"><span className="a-label">Служба доставки</span><input name="carrier" className="a-input" /></label>
          </>
        )}
        {to === "REFUNDED" && paidStatus && (
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" name="restock" className="size-4" /> Товар возвращён — вернуть на склад
          </label>
        )}
      </div>
    </ActionForm>
  );
}
