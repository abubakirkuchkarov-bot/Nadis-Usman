import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, isLocale } from "@/lib/i18n/config";

const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const;

function preferredLocale(req: NextRequest): string {
  const cookie = req.cookies.get("NEXT_LOCALE")?.value;
  if (isLocale(cookie)) return cookie;
  const accept = req.headers.get("accept-language")?.toLowerCase() ?? "";
  for (const part of accept.split(",")) {
    const tag = part.split(";")[0].trim().slice(0, 2);
    if (isLocale(tag)) return tag;
  }
  return defaultLocale;
}

export function proxy(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl;
  const first = pathname.split("/")[1];

  let res: NextResponse;
  if (!isLocale(first)) {
    const url = req.nextUrl.clone();
    url.pathname = `/${preferredLocale(req)}${pathname === "/" ? "" : pathname}`;
    res = NextResponse.redirect(url, 307);
  } else {
    res = NextResponse.next();
    if (req.cookies.get("NEXT_LOCALE")?.value !== first) {
      res.cookies.set("NEXT_LOCALE", first, { path: "/", maxAge: 365 * 86400, sameSite: "lax" });
    }
  }

  // Last-touch UTM attribution, attached to the order at checkout.
  if (UTM_KEYS.some((k) => searchParams.has(k))) {
    const utm: Record<string, string> = {};
    for (const k of UTM_KEYS) {
      const v = searchParams.get(k);
      if (v) utm[k.slice(4)] = v.slice(0, 100);
    }
    res.cookies.set("nds_utm", JSON.stringify(utm), { path: "/", maxAge: 30 * 86400, sameSite: "lax", httpOnly: true });
  }
  return res;
}

export const config = {
  matcher: ["/((?!api|admin|media|_next|favicon|icon|apple-icon|robots.txt|sitemap.xml|manifest|.*\\..*).*)"],
};

