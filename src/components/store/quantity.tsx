"use client";
import { IconMinus, IconPlus } from "../ui/icons";

export function Quantity({ value, max, onChange, label, disabled }: { value: number; max: number; onChange: (n: number) => void; label: string; disabled?: boolean }) {
  return (
    <div className="inline-flex h-10 items-center border border-line" role="group" aria-label={label}>
      <button type="button" className="grid h-full w-10 place-items-center disabled:opacity-30" onClick={() => onChange(value - 1)} disabled={disabled || value <= 1} aria-label="−">
        <IconMinus />
      </button>
      <span className="w-8 text-center text-sm tabular-nums" aria-live="polite">{value}</span>
      <button type="button" className="grid h-full w-10 place-items-center disabled:opacity-30" onClick={() => onChange(value + 1)} disabled={disabled || value >= max} aria-label="+">
        <IconPlus />
      </button>
    </div>
  );
}
