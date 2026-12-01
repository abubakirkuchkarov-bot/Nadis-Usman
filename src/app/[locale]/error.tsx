"use client";

export default function StoreError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="container-x flex flex-col items-center gap-5 py-32 text-center">
      <h1 className="font-display text-3xl font-light">Что-то пошло не так · Xatolik yuz berdi · Something went wrong</h1>
      <button className="btn-primary" onClick={reset}>↻</button>
    </div>
  );
}
