import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { getAdminLang, adminTitle } from "@/server/admin-lang";
import { makeT, tk } from "@/lib/admin-i18n";
import { ROLE_LABEL } from "@/lib/admin-i18n/roles";
import { formatDate } from "@/lib/format";
import { botConfigured, ownerChatIds } from "@/server/telegram/bot";
import { botUsername, staffLinkPayload } from "@/server/telegram/link-account";
import { queueStats } from "@/server/notifications";
import { allowedNotify, defaultNotify, NOTIFY_HINT, NOTIFY_LABEL, isStaffNotify } from "@/lib/staff-notify";
import { PageTitle, Field, Check, Pill, Rows, Row, Stats, Empty } from "@/components/admin/parts";
import { ActionForm } from "@/components/admin/ui";
import { flushNow, retryMessage, saveRecipient, sendTest } from "./actions";

export const generateMetadata = adminTitle("Telegram-уведомления");

const STATUS_TONE = { SENT: "ok", PENDING: "warn", FAILED: "danger" } as const;
const STATUS_LABEL = { SENT: tk("доставлено"), PENDING: tk("в очереди"), FAILED: tk("не доставлено") };

export default async function NotificationsAdmin() {
  await requireStaffPage("staff.edit");
  const lang = await getAdminLang();
  const t = makeT(lang);
  const bot = botUsername();
  const configured = botConfigured();
  const canLink = Boolean(bot && process.env.SESSION_SECRET);
  const [staff, { pending, failed, sent24 }, log] = await Promise.all([
    prisma.staffUser.findMany({ where: { isActive: true }, orderBy: [{ role: "asc" }, { name: "asc" }] }),
    queueStats(),
    prisma.telegramMessage.findMany({ orderBy: { createdAt: "desc" }, take: 30, include: { staff: { select: { name: true } }, event: { select: { order: { select: { number: true } } } } } }),
  ]);
  const connected = staff.filter((s) => s.telegramChatId).length;
  const extra = ownerChatIds();
  const kindLabel = (k: string) => (isStaffNotify(k) ? t(NOTIFY_LABEL[k]) : k === "CUSTOMER_STATUS" ? t("Клиенту: статус заказа") : k);

  return (
    <>
      <PageTitle
        eyebrow={t("Магазин")}
        title={t("Telegram-уведомления")}
        subtitle={t("Новые заказы и смена статусов приходят сотрудникам в Telegram через бота магазина. Каждый выбирает, что получать. Если Telegram недоступен, заказ всё равно сохраняется, а сообщение отправляется повторно.")}
      >
        <ActionForm action={flushNow} submit={t("Отправить очередь сейчас")} inline />
      </PageTitle>

      {!configured && (
        <p className="mb-6 border border-warn/30 bg-warn/5 px-4 py-3 text-sm leading-relaxed">
          {t("Бот не подключён: на сервере не задан TELEGRAM_BOT_TOKEN. Заказы сохраняются, уведомления ждут в очереди и уйдут, когда токен будет задан (в пределах 48 часов).")}
        </p>
      )}

      <Stats
        items={[
          { label: t("Бот"), value: bot ? `@${bot}` : "—", note: configured ? t("токен задан") : t("токен не задан") },
          { label: t("Подключено сотрудников"), value: `${connected} / ${staff.length}`, note: extra.length ? t("и ещё чатов из настроек сервера: {n}", { n: extra.length }) : t("из активных") },
          { label: t("В очереди"), value: pending, note: t("ждут отправки или повтора") },
          { label: t("Доставлено за 24 ч"), value: sent24 },
          { label: t("Не доставлено за 7 дней"), value: failed, note: failed ? t("см. журнал ниже") : t("всё в порядке") },
        ]}
      />

      <section className="mt-10">
        <h2 className="a-h2 mb-1">{t("Получатели")}</h2>
        <p className="a-hint mb-5">
          {t("Сотрудник получает только то, что ему разрешено видеть в админке. Склад не получает маркетинг, маркетолог — заказы. О своих действиях человек уведомление не получает.")}
        </p>
        <Rows>
          {staff.map((s) => {
            const allowed = allowedNotify(s.role);
            const chosen = s.telegramChatId || s.telegramNotify.length ? s.telegramNotify : defaultNotify(s.role);
            const link = canLink ? `https://t.me/${bot}?start=${staffLinkPayload(s.id)}` : null;
            return (
              <Row
                key={s.id}
                action={t("Настроить")}
                summary={
                  <>
                    <span className="font-medium">{s.name}</span>
                    <Pill tone="muted">{t(ROLE_LABEL[s.role])}</Pill>
                    {s.telegramChatId ? <Pill tone="ok">{t("Telegram подключён")}</Pill> : <Pill tone="muted">{t("не подключён")}</Pill>}
                    {s.telegramChatId && (
                      <span className="text-xs text-muted">
                        {s.telegramNotify.length ? s.telegramNotify.filter(isStaffNotify).map((k) => t(NOTIFY_LABEL[k])).join(" · ") : t("ничего не выбрано")}
                      </span>
                    )}
                  </>
                }
              >
                <div className="grid gap-8 lg:grid-cols-[1fr_1.4fr]">
                  <div>
                    <h3 className="a-label">{t("Как подключить")}</h3>
                    {link ? (
                      <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-ink-soft">
                        <li>{t("Отправьте сотруднику ссылку (действует 24 часа):")}<br /><a href={link} target="_blank" rel="noopener noreferrer" className="break-all font-mono text-[12px] text-ink underline underline-offset-4">{link}</a></li>
                        <li>{t("Сотрудник открывает её в Telegram и нажимает «Старт» — chat id сохранится сам.")}</li>
                        <li>{t("Или введите chat id вручную: бот присылает его по команде /id.")}</li>
                      </ol>
                    ) : (
                      <p className="mt-2 text-sm leading-relaxed text-ink-soft">{t("Введите chat id вручную. Ссылка для подключения появится, когда на сервере будет задан TELEGRAM_BOT_USERNAME.")}</p>
                    )}
                    {s.telegramChatId && (
                      <ActionForm action={sendTest} submit={t("Отправить тестовое сообщение")} className="mt-5">
                        <input type="hidden" name="id" value={s.id} />
                      </ActionForm>
                    )}
                  </div>
                  <ActionForm action={saveRecipient} submit={t("Сохранить")}>
                    <input type="hidden" name="id" value={s.id} />
                    <Field label="Chat id" name="chatId" defaultValue={s.telegramChatId} placeholder="123456789" hint={t("Пусто — уведомления этому сотруднику не отправляются.")} />
                    <fieldset className="mt-5">
                      <legend className="a-label">{t("Что присылать")}</legend>
                      {allowed.length ? (
                        <div className="mt-2 grid gap-3 sm:grid-cols-2">
                          {allowed.map((k) => (
                            <Check key={k} name="notify[]" value={k} label={t(NOTIFY_LABEL[k])} hint={t(NOTIFY_HINT[k])} defaultChecked={chosen.includes(k)} />
                          ))}
                        </div>
                      ) : (
                        <p className="mt-2 text-sm text-muted">{t("Этой роли уведомления не положены.")}</p>
                      )}
                    </fieldset>
                  </ActionForm>
                </div>
              </Row>
            );
          })}
        </Rows>
        {extra.length > 0 && (
          <p className="a-hint mt-4">{t("Ещё {n} чат(ов) заданы в TELEGRAM_OWNER_CHAT_IDS на сервере и получают все уведомления. Удобнее подключить людей здесь, а эту переменную оставить пустой.", { n: extra.length })}</p>
        )}
      </section>

      <section className="a-card mt-10 overflow-x-auto">
        <h2 className="a-h2">{t("Журнал отправки")}</h2>
        <p className="a-hint mb-5 mt-1">{t("Последние 30 сообщений. Неудачные повторяются автоматически: через 1, 2, 5, 10, 20, 40 минут, затем раз в 1–2 часа, всего до 8 попыток.")}</p>
        {log.length ? (
          <table className="a-table">
            <thead>
              <tr><th>{t("Когда")}</th><th>{t("Кому")}</th><th>{t("Тип")}</th><th>{t("Заказ")}</th><th>{t("Статус")}</th><th>{t("Попыток")}</th><th>{t("Ошибка")}</th><th /></tr>
            </thead>
            <tbody>
              {log.map((m) => {
                const st = (m.status in STATUS_TONE ? m.status : "PENDING") as keyof typeof STATUS_TONE;
                return (
                  <tr key={m.id}>
                    <td className="whitespace-nowrap text-muted">{formatDate(m.createdAt, lang, true)}</td>
                    <td>{m.staff?.name ?? (m.kind === "CUSTOMER_STATUS" ? t("клиент") : t("чат из настроек сервера"))}</td>
                    <td>{kindLabel(m.kind)}</td>
                    <td className="whitespace-nowrap">{m.event?.order.number ?? "—"}</td>
                    <td><Pill tone={STATUS_TONE[st]}>{t(STATUS_LABEL[st])}</Pill></td>
                    <td className="tabular-nums">{m.attempts}</td>
                    <td className="max-w-[260px] text-xs text-muted">{m.lastError ?? ""}</td>
                    <td>
                      {m.status !== "SENT" && (
                        <ActionForm action={retryMessage} submit={t("Повторить")} inline>
                          <input type="hidden" name="id" value={m.id} />
                        </ActionForm>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <Empty text={t("Сообщений пока не было.")} />
        )}
      </section>
    </>
  );
}
