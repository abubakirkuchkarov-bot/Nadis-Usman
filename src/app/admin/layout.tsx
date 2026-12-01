import type { Metadata } from "next";
import { Cormorant_Garamond, Manrope } from "next/font/google";
import "../globals.css";

const display = Cormorant_Garamond({ subsets: ["latin", "cyrillic"], weight: ["400", "500"], variable: "--font-display-serif" });
const body = Manrope({ subsets: ["latin", "cyrillic"], weight: ["400", "500", "600"], variable: "--font-body" });

export const metadata: Metadata = { title: { default: "Админ-панель", template: "%s · NADISOSMAN Admin" }, robots: { index: false, follow: false } };

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className={`${display.variable} ${body.variable}`}>
      <body className="min-h-dvh bg-milk/60">{children}</body>
    </html>
  );
}
