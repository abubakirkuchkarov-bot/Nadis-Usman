import { redirect } from "next/navigation";
import { getStaff } from "@/server/auth/staff";
import { LoginForm } from "./form";

export const metadata = { title: "Вход" };

export default async function AdminLogin() {
  if (await getStaff()) redirect("/admin");
  return (
    <div className="grid min-h-dvh place-items-center p-4">
      <div className="w-full max-w-sm">
        <p className="text-center font-display text-3xl tracking-[0.22em]">NADISOSMAN</p>
        <p className="mb-8 mt-1 text-center text-xs uppercase tracking-[0.2em] text-muted">Админ-панель</p>
        <LoginForm />
      </div>
    </div>
  );
}
