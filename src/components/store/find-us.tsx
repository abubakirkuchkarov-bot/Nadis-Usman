import type { Dictionary } from "@/lib/i18n";
import { tr, type Locale } from "@/lib/i18n/config";
import { openState, routeLinks, type StoreLocation } from "@/lib/store-location";

const MAP_LANG: Record<Locale, string> = { ru: "ru_RU", uz: "uz_UZ", en: "en_US" };

/** Shop address on a muted map: address, week schedule, contacts and directions. */
export function FindUs({ location, locale, dict, phone, instagram, as: Heading = "h2" }: {
  location: StoreLocation | null; locale: Locale; dict: Dictionary; phone: string; instagram: string; as?: "h2" | "h3";
}) {
  if (!location?.addressRu) return null;
  const d = dict.findUs;
  const { today, open } = openState(location.hours);
  const hasHours = location.hours.some(Boolean);
  const landmark = tr(location, "landmark", locale);
  const point = location.lat !== null && location.lon !== null ? { lat: location.lat, lon: location.lon } : null;
  const route = point && routeLinks(point);
  const handle = instagram.match(/instagram\.com\/([\w.]+)/)?.[1];

  return (
    <div className={`relative isolate border border-line bg-milk ${point ? "lg:flex lg:min-h-[640px] lg:items-center lg:p-10" : ""}`}>
      {point && route && (
        <div className="relative h-72 overflow-hidden sm:h-96 lg:absolute lg:inset-y-0 lg:left-[32%] lg:right-0 lg:-z-10 lg:h-auto">
          {/* The map is a picture here: it must not swallow page scrolling. A click opens the place in Yandex Maps. */}
          <iframe
            src={`https://yandex.uz/map-widget/v1/?ll=${point.lon}%2C${point.lat}&z=16&lang=${MAP_LANG[locale]}`}
            title={d.map}
            loading="lazy"
            tabIndex={-1}
            referrerPolicy="strict-origin-when-cross-origin"
            className="pointer-events-none absolute inset-0 size-full border-0 [filter:grayscale(1)_sepia(.18)_contrast(.88)_brightness(1.06)]"
          />
          <span aria-hidden className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-full flex-col items-center drop-shadow-lg">
            <span className="grid size-16 place-items-center rounded-full border border-sand bg-ink font-display text-3xl text-sand outline-4 outline-ink">N</span>
            <span className="h-5 w-0.5 bg-ink" />
          </span>
          <a href={route.place} target="_blank" rel="noopener noreferrer" aria-label={d.map} className="absolute inset-0 focus-visible:-outline-offset-4" />
        </div>
      )}

      <div className={`relative bg-paper p-6 sm:p-10 ${point ? "lg:w-[520px] lg:shadow-[0_24px_60px_-30px_rgb(21_20_19/0.35)]" : "max-w-3xl"}`}>
        <Heading className="font-display text-4xl font-light tracking-tight sm:text-5xl">{d.title}</Heading>
        <address className="mt-5 not-italic">
          <p className="font-display text-2xl leading-snug lining-nums">{tr(location, "address", locale)}</p>
          {landmark && <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">{landmark}</p>}
        </address>

        {hasHours && (
          <div className="mt-8 border-t border-line pt-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-[15px] font-medium">{d.hours}</p>
              <p className={`flex items-center gap-2 text-sm ${open ? "text-ok" : "text-muted"}`}>
                <span aria-hidden className={`size-2 rounded-full ${open ? "bg-ok" : "bg-sand-dark"}`} />
                {open ? d.openNow : d.closedNow}
              </p>
            </div>
            <ul className="mt-4 grid grid-cols-7 gap-1 text-center">
              {location.hours.map((h, i) => {
                const [from, to] = h.split("–");
                return (
                  <li key={i} aria-current={i === today ? "date" : undefined} className={`flex flex-col items-center gap-1.5 py-2.5 text-[12px] tabular-nums ${i === today ? "bg-ink text-ivory" : "bg-milk"}`}>
                    <span className="font-medium">{d.days[i]}</span>
                    {h ? <span className="leading-tight">{from}<span className="sr-only">–</span><br />{to}</span> : <span className={`leading-tight ${i === today ? "" : "text-muted"}`}><span aria-hidden>—</span><span className="sr-only">{d.dayOff}</span><br /></span>}
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {(phone || handle) && (
          <ul className="mt-6 flex flex-wrap gap-x-8 gap-y-2 text-[15px]">
            {phone && <li><a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className="link-underline inline-block py-1">{phone}</a></li>}
            {handle && <li><a href={instagram} target="_blank" rel="noopener noreferrer" className="link-underline inline-block py-1">@{handle}</a></li>}
          </ul>
        )}

        {route && (
          <div className="mt-7">
            <a href={route.yandex} target="_blank" rel="noopener noreferrer" className="btn-primary w-full">{d.route}</a>
            <a href={route.google} target="_blank" rel="noopener noreferrer" className="link-underline mt-3 inline-block py-1 text-sm text-ink-soft">{d.routeGoogle}</a>
          </div>
        )}
      </div>
    </div>
  );
}
