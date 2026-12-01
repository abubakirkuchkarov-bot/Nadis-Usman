# Деплой: GitHub + Vercel

Каждый шаг ниже требует ваших аккаунтов и ключей, поэтому выполняет их владелец. В репозитории нет ни одного секрета: всё задаётся переменными окружения.

## 0. Что понадобится

| Сервис | Зачем | Варианты |
|---|---|---|
| PostgreSQL | база данных | Neon, Supabase, Railway, Vercel Marketplace (Neon / Supabase) |
| S3-совместимое хранилище | фото товаров | Cloudflare R2 (дёшево, без платы за трафик), AWS S3, Backblaze B2 |
| Telegram-бот | уведомления владельцу и клиентам, рассылки | @BotFather |
| GitHub | код | приватный репозиторий |
| Vercel | хостинг | Hobby для старта, Pro для коммерческого магазина (условия Vercel запрещают коммерческое использование Hobby) |
| Домен | адрес магазина | любой регистратор |

## 1. GitHub

```bash
git remote add origin git@github.com:<you>/nadisosman.git
git push -u origin main
```

Перед первым push проверьте, что `.env` не попадает в коммит (`git status` его не показывает — он в `.gitignore`).

## 2. База данных

1. Создайте базу у провайдера и скопируйте строку подключения с `sslmode=require`. Для Neon берите pooled-строку.
2. Примените миграции и начальные данные со своего компьютера:

```bash
DATABASE_URL="postgresql://…" OWNER_EMAIL="you@…" OWNER_PASSWORD="…" npm run db:migrate
DATABASE_URL="postgresql://…" OWNER_EMAIL="you@…" OWNER_PASSWORD="…" npm run db:seed
```

Демо-товары в production не загружайте.

## 3. Хранилище фото (пример: Cloudflare R2)

1. Создайте bucket, например `nadisosman-media`.
2. Откройте публичный доступ (r2.dev или свой поддомен, например `media.nadisosman.uz`). Это URL для `S3_PUBLIC_URL`.
3. Создайте API-токен с правами Object Read & Write только на этот bucket.
4. Настройте CORS, чтобы браузер мог загружать фото напрямую (presigned PUT):

```json
[{ "AllowedOrigins": ["https://nadisosman.uz"], "AllowedMethods": ["PUT"], "AllowedHeaders": ["content-type"], "MaxAgeSeconds": 3600 }]
```

Оригиналы (`originals/…`) по прямым ссылкам не выдаются: сайт показывает только WebP-копии из `public/…`. Если нужно полностью закрыть оригиналы, ограничьте публичный доступ префиксом `public/` правилом на стороне хранилища.

## 4. Vercel

1. Vercel → Add New → Project → импортируйте репозиторий. Фреймворк и команды берутся из `vercel.json`.
2. Settings → Environment Variables (Production и Preview):

| Переменная | Значение |
|---|---|
| `DATABASE_URL` | строка подключения (для Preview лучше отдельная база или ветка Neon) |
| `APP_URL` | `https://nadisosman.uz` |
| `SESSION_SECRET` | 48+ случайных символов |
| `CRON_SECRET` | 16+ случайных символов |
| `STORAGE_DRIVER` | `s3` |
| `S3_BUCKET`, `S3_REGION` (`auto` для R2), `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_URL` | из шага 3 |
| `TELEGRAM_MANAGER_USERNAME` | `nadisosman` |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_OWNER_CHAT_IDS`, `TELEGRAM_WEBHOOK_SECRET` | шаг 5 |
| `NEXT_PUBLIC_GA4_ID`, `NEXT_PUBLIC_META_PIXEL_ID` | по желанию |

Локальная папка `.local/storage` на Vercel не работает: без `STORAGE_DRIVER=s3` загрузка фото выдаст понятную ошибку.

Фото товаров браузер загружает напрямую в хранилище, поэтому для них действует лимит из Настроек (по умолчанию 30 МБ). Картинки для баннеров, коллекций и Instagram-плиток проходят через функцию Vercel, а она принимает не больше 4,5 МБ. Такие файлы перед загрузкой уменьшите.

3. Deploy. Затем Settings → Domains → добавьте домен и пропишите DNS-записи, которые покажет Vercel.

### Расписания (Vercel Schedules)

`vercel.json` объявляет две задачи:

| Имя | Когда | Что делает |
|---|---|---|
| `expire-reservations` | каждые 15 минут | отменяет неоплаченные заказы с истёкшим резервом и возвращает товар на склад |
| `abandoned-carts` | каждый час | напоминает о брошенных корзинах (в Telegram, если клиент подключил бота) и присылает сводку владельцу |

Маршруты публичные и принимают только `Authorization: Bearer <CRON_SECRET>`: без переменной `CRON_SECRET` они отвечают 401. На тарифе Hobby задачи запускаются с разбросом до 15 минут. Проверка после деплоя:

```bash
vercel schedules list
vercel schedules invoke expire-reservations
vercel schedules executions list expire-reservations --since 1d
```

### Миграции при обновлениях

Если в обновлении есть новая папка в `prisma/migrations/`, перед деплоем выполните `npm run db:migrate` с production-`DATABASE_URL`. Миграции в репозитории только добавляют изменения и не удаляют данные.

## 5. Telegram-бот

1. @BotFather → `/newbot`. Сохраните токен (`TELEGRAM_BOT_TOKEN`) и имя бота без @ (`TELEGRAM_BOT_USERNAME`).
2. Узнайте свой chat id: напишите боту `/start`, затем откройте `https://api.telegram.org/bot<TOKEN>/getUpdates` и найдите `"chat":{"id":…}`. Несколько id перечисляются через запятую в `TELEGRAM_OWNER_CHAT_IDS`.
3. Придумайте `TELEGRAM_WEBHOOK_SECRET` (только буквы, цифры, `_` и `-`).
4. После деплоя зарегистрируйте webhook:

```bash
curl -s "https://api.telegram.org/bot<TOKEN>/setWebhook" \
  -d "url=https://nadisosman.uz/api/telegram/webhook" \
  -d "secret_token=<TELEGRAM_WEBHOOK_SECRET>" \
  -d 'allowed_updates=["message"]'
```

Проверьте в админке: Маркетинг → Telegram-бот → «токен задан». В журнале уведомлений появятся записи `SENT`.

Оплата идёт в личный чат менеджера `@nadisosman` (`TELEGRAM_MANAGER_USERNAME`). Бот для этого не нужен.

## 6. Meta (Facebook / Instagram)

- Pixel: `NEXT_PUBLIC_META_PIXEL_ID`. Скрипт загружается только после согласия посетителя на cookie.
- Каталог: Commerce Manager → Каталог → Источники данных → Запланированный фид → `https://nadisosman.uz/api/feeds/meta?locale=ru` (ежедневно).

## 7. Проверка после деплоя

- [ ] Главная открывается на `/ru`, `/uz`, `/en`; работают `robots.txt` и `sitemap.xml`
- [ ] Вход в `/admin` под владельцем; создан хотя бы один сотрудник-менеджер
- [ ] Товар создан, фото загружено (видно WebP-копии), остатки заданы, статус «Активен»
- [ ] Тестовый заказ: номер `NDS-2026-…`, кнопка Telegram открывает чат @nadisosman с текстом заказа
- [ ] Владелец получил уведомление о заказе в Telegram
- [ ] Подтверждение оплаты в админке; заказ появился в выручке на Dashboard
- [ ] `vercel schedules list` показывает обе задачи
- [ ] Юридические тексты (оферта, политика конфиденциальности, возврат) заменены реальными в Контент → Страницы
