import { requireStaffPage } from "@/server/auth/staff";
import { getSetting } from "@/server/settings";
import { getAdminLang, adminTitle } from "@/server/admin-lang";
import { makeT } from "@/lib/admin-i18n";
import { listInbox, loadCatalog, suggestPlacements } from "@/server/photo-studio";
import { PageTitle } from "@/components/admin/parts";
import { PhotoStudio } from "@/components/admin/photo-studio";

export const generateMetadata = adminTitle("Фотостудия");

export default async function PhotosPage() {
  await requireStaffPage("products.edit");
  const t = makeT(await getAdminLang());
  const [maxMbSetting, items, suggestions, catalog] = await Promise.all([getSetting("uploads.maxFileMb"), listInbox(), suggestPlacements(), loadCatalog()]);
  const maxMb = Number(process.env.MAX_UPLOAD_MB) || maxMbSetting;
  return (
    <>
      <PageTitle eyebrow={t("Каталог")} title={t("Фотостудия")} subtitle={t("Загрузите всю съёмку разом: фото с артикулом в названии встанут сами, остальные расставите выбором товара и цвета.")} />
      <PhotoStudio maxMb={maxMb} initial={{ items, suggestions, products: catalog.products }} />
    </>
  );
}
