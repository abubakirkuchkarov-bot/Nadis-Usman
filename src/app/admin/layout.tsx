import type { Metadata } from "next";
import { Cormorant_Garamond, Manrope } from "next/font/google";
import { getAdminLang } from "@/server/admin-lang";
import "../globals.css";

const display = Cormorant_Garamond({ subsets: ["latin", "cyrillic"], weight: ["400", "500"], variable: "--font-display-serif" });
const body = Manrope({ subsets: ["latin", "cyrillic"], weight: ["400", "500", "600"], variable: "--font-body" });

export const metadata: Metadata = { title: { default: "NADISOSMAN Admin", template: "%s · NADISOSMAN Admin" }, robots: { index: false, follow: false } };

export default async function AdminRootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getAdminLang();
  return (
    <html lang={lang === "uz" ? "uz-Latn" : "ru"} className={`${display.variable} ${body.variable}`}>
      <body className="min-h-dvh bg-ivory text-ink">{children}</body>
    </html>
  );
}
