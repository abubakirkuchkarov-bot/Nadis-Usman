import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { PageTitle, Field, Check, Select, I18nFields } from "@/components/admin/parts";
import { ActionForm, Submit } from "@/components/admin/ui";
import { ImageUrlField } from "@/components/admin/image-url-field";
import { deleteBanner, saveBanner } from "./actions";

export const metadata = { title: "Баннеры" };
const PL = { HERO: "Главный экран (hero)", PROMO_STRIP: "Полоса над шапкой (только заголовок + ссылка)", COLLECTION: "Не используется" } as const;
const dt = (d: Date | null) => (d ? new Date(d.getTime() + 5 * 3600_000).toISOString().slice(0, 16) : "");

type B = Awaited<ReturnType<typeof prisma.banner.findMany>>[number];

export default async function BannersAdmin() {
  await requireStaffPage("banners.edit");
  const banners = await prisma.banner.findMany({ orderBy: [{ placement: "asc" }, { sortOrder: "asc" }] });
  return (
    <>
      <PageTitle title="Баннеры" subtitle="Если активного hero-баннера нет, на главной показывается текстовый блок из «Контента»." />
      <div className="space-y-3">
        {banners.map((b) => (
          <details key={b.id} className="a-card">
            <summary className="flex cursor-pointer flex-wrap items-center gap-3">
              {b.imageUrl && <img src={b.imageUrl} alt="" className="h-10 w-16 rounded object-cover" />}
              <span className="font-medium">{b.titleRu || "(без заголовка)"}</span>
              <span className="text-xs text-muted">{PL[b.placement]}{b.isActive ? "" : " · выключен"}</span>
            </summary>
            <ActionForm action={saveBanner} submit="Сохранить" className="mt-4">
              <input type="hidden" name="id" value={b.id} />
              <BannerFields b={b} />
            </ActionForm>
            <ActionForm action={deleteBanner} confirm="Удалить баннер?" className="mt-3"><input type="hidden" name="id" value={b.id} /><Submit label="Удалить" danger /></ActionForm>
          </details>
        ))}
        <details className="a-card" open={!banners.length}>
          <summary className="cursor-pointer font-medium">+ Новый баннер</summary>
          <ActionForm action={saveBanner} submit="Создать" resetOnSuccess className="mt-4"><BannerFields /></ActionForm>
        </details>
      </div>
    </>
  );
}

function BannerFields({ b }: { b?: B }) {
  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-4">
        <Select label="Место" name="placement" defaultValue={b?.placement ?? "HERO"} options={Object.entries(PL).map(([value, label]) => ({ value, label }))} />
        <Field label="Ссылка" name="href" defaultValue={b?.href} placeholder="/ru/sale" />
        <Field label="Порядок" name="sortOrder" type="number" defaultValue={b?.sortOrder ?? 0} />
        <div className="flex items-end pb-2"><Check label="Активен" name="isActive" defaultChecked={b?.isActive ?? true} /></div>
        <Field label="Показывать с" name="startsAt" type="datetime-local" defaultValue={b ? dt(b.startsAt) : ""} />
        <Field label="Показывать до" name="endsAt" type="datetime-local" defaultValue={b ? dt(b.endsAt) : ""} />
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <ImageUrlField name="imageUrl" label="Изображение (десктоп)" defaultValue={b?.imageUrl} folder="banners" />
        <ImageUrlField name="mobileImageUrl" label="Изображение (мобильный, необязательно)" defaultValue={b?.mobileImageUrl} folder="banners" />
      </div>
      <I18nFields label="Заголовок" name="title" values={b && { ru: b.titleRu, uz: b.titleUz, en: b.titleEn }} />
      <I18nFields label="Подзаголовок" name="subtitle" values={b && { ru: b.subtitleRu, uz: b.subtitleUz, en: b.subtitleEn }} />
      <I18nFields label="Текст кнопки" name="cta" values={b && { ru: b.ctaRu, uz: b.ctaUz, en: b.ctaEn }} />
    </div>
  );
}
