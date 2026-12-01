import Link from "next/link";

export default function NotFound() {
  return (
    <div className="container-x flex flex-col items-center gap-5 py-32 text-center">
      <p className="font-display text-7xl font-light text-sand-dark">404</p>
      <h1 className="font-display text-3xl font-light">Страница не найдена · Sahifa topilmadi · Page not found</h1>
      <Link href="/" className="btn-primary">NADISOSMAN</Link>
    </div>
  );
}
