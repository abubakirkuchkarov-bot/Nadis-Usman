import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { getAdminLang, adminTitle } from "@/server/admin-lang";
import { makeT, tk, type T } from "@/lib/admin-i18n";
import { PageTitle, Field, Check, Select, I18nFields, Pill, Rows, Row } from "@/components/admin/parts";
import { ActionForm, Submit } from "@/components/admin/ui";
import { ImageUrlField } from "@/components/admin/image-url-field";
import { deleteBanner, saveBanner } from "./actions";

export const generateMetadata = adminTitle("Баннеры");
const PL = { HERO: tk("Главный экран (hero)"), PROMO_STRIP: tk("Полоса над шапкой (только заголовок + ссылка)"), COLLECTION: tk("Не используется") } as const;
const dt = (d: Date | null) => (d ? new Date(d.getTime() + 5 * 3600_000).toISOString().slice(0, 16) : "");

type B = Awaited<ReturnType<typeof prisma.banner.findMany>>[number];

export default async function BannersAdmin() {
  await requireStaffPage("banners.edit");
  const t = makeT(await getAdminLang());
  const banners = await prisma.banner.findMany({ orderBy: [{ placement: "asc" }, { sortOrder: "asc" }] });
  return (
    <>
      <PageTitle eyebrow={t("Продвижение")} title={t("Баннеры")} subtitle={t("Главный экран сайта и полоса над шапкой. Если активного hero-баннера нет, на главной показывается текстовый блок из «Контента сайта».")} />
      <Rows>
        {banners.map((b) => (
          <Row
            key={b.id}
            action={t("Изменить")}
            summary={
              <>
                {b.imageUrl || b.mobileImageUrl ? <img src={b.imageUrl || b.mobileImageUrl} alt="" className="h-11 w-20 object-cover" /> : <span className="h-11 w-20 bg-milk" />}
                <span className="font-medium">{b.titleRu || t("(без заголовка)")}</span>
                <span className="text-xs text-muted">{t(PL[b.placement])}</span>
                {!b.isActive && <Pill tone="muted">{t("выключен")}</Pill>}
              </>
            }
          >
            <ActionForm action={saveBanner} submit={t("Сохранить")}>
              <input type="hidden" name="id" value={b.id} />
              <BannerFields t={t} b={b} />
            </ActionForm>
            <ActionForm action={deleteBanner} confirm={t("Удалить баннер?")} className="mt-6 border-t border-line pt-4"><input type="hidden" name="id" value={b.id} /><Submit label={t("Удалить")} danger /></ActionForm>
          </Row>
        ))}
        <Row open={!banners.length} summary={<span className="text-[12px] font-medium uppercase tracking-[0.14em]">+ {t("Новый баннер")}</span>}>
          <ActionForm action={saveBanner} submit={t("Создать")} resetOnSuccess><BannerFields t={t} /></ActionForm>
        </Row>
      </Rows>
    </>
  );
}

function BannerFields({ t, b }: { t: T; b?: B }) {
  return (
    <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-4">
        <Select label={t("Место")} name="placement" defaultValue={b?.placement ?? "HERO"} options={Object.entries(PL).map(([value, label]) => ({ value, label: t(label) }))} />
        <Field label={t("Ссылка")} name="href" defaultValue={b?.href} placeholder="/ru/sale" />
        <Field label={t("Порядок")} name="sortOrder" type="number" defaultValue={b?.sortOrder ?? 0} />
        <div className="flex items-end pb-2.5"><Check label={t("Активен")} name="isActive" defaultChecked={b?.isActive ?? true} /></div>
        <Field label={t("Показывать с")} name="startsAt" type="datetime-local" defaultValue={b ? dt(b.startsAt) : ""} />
        <Field label={t("Показывать до")} name="endsAt" type="datetime-local" defaultValue={b ? dt(b.endsAt) : ""} />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <ImageUrlField name="imageUrl" label={t("Изображение (десктоп)")} defaultValue={b?.imageUrl} folder="banners" />
        <ImageUrlField name="mobileImageUrl" label={t("Изображение (мобильный, необязательно)")} defaultValue={b?.mobileImageUrl} folder="banners" />
        <p className="a-hint md:col-span-2">{t("Есть только вертикальное фото? Загрузите его в мобильное поле, а десктоп оставьте пустым: фото встанет рядом с текстом и не обрежется.")}</p>
      </div>
      <I18nFields label={t("Заголовок")} name="title" values={b && { ru: b.titleRu, uz: b.titleUz, en: b.titleEn }} />
      <I18nFields label={t("Подзаголовок")} name="subtitle" values={b && { ru: b.subtitleRu, uz: b.subtitleUz, en: b.subtitleEn }} />
      <I18nFields label={t("Текст кнопки")} name="cta" values={b && { ru: b.ctaRu, uz: b.ctaUz, en: b.ctaEn }} />
    </div>
  );
}
