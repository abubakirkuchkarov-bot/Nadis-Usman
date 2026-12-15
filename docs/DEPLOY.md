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

Владелец: `npm run owner:production` создаёт учётную запись владельца в боевой базе или меняет её пароль. Пароль вводится с клавиатуры и нигде не сохраняется.

## 3. Хранилище фото

### Вариант А: Neon Object Storage (используется сейчас)

Подключается вместе с базой Neon: ключи `AWS_*` интеграция добавляет в Vercel сама. Задайте только `STORAGE_DRIVER=s3` и `S3_BUCKET`, остальные `S3_*` оставьте пустыми. Bucket приватный, фото отдаёт сам сайт (`/media/public/…`) через кэш Vercel. Для загрузки фото из админки в bucket нужен CORS (JSON ниже). Бесплатно: 5 ГБ файлов и 5 ГБ трафика в месяц на проект.

### Вариант Б: Cloudflare R2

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

`vercel.json` объявляет три задачи:

| Имя | Когда | Что делает |
|---|---|---|
| `expire-reservations` | каждые 15 минут | отменяет неоплаченные заказы с истёкшим резервом и возвращает товар на склад |
| `abandoned-carts` | каждый час | напоминает о брошенных корзинах (в Telegram, если клиент подключил бота) и присылает сводку владельцу |
| `telegram-notifications` | каждые 15 минут | досылает Telegram-уведомления сотрудникам, которые не ушли сразу (Telegram был недоступен, токен ещё не задан) |

Маршруты публичные и принимают только `Authorization: Bearer <CRON_SECRET>`: без переменной `CRON_SECRET` они отвечают 401. На тарифе Hobby задачи запускаются с разбросом до 15 минут. Проверка после деплоя:

```bash
vercel schedules list
vercel schedules invoke expire-reservations
vercel schedules executions list expire-reservations --since 1d
```

### Миграции при обновлениях

Если в обновлении есть новая папка в `prisma/migrations/`, перед деплоем выполните `npm run db:migrate` с production-`DATABASE_URL`. Миграции в репозитории только добавляют изменения и не удаляют данные.

## 5. Telegram-бот

Бот магазина — @NadisOsman_bot. Он же отправляет уведомления о заказах сотрудникам.

| Переменная | Значение |
|---|---|
| `TELEGRAM_BOT_TOKEN` | токен от @BotFather. Только в настройках Vercel и в локальном `.env`, никогда в Git |
| `TELEGRAM_BOT_USERNAME` | `NadisOsman_bot` (без @): ссылки «Подключить Telegram» для клиентов и сотрудников |
| `TELEGRAM_WEBHOOK_SECRET` | случайная строка из букв, цифр, `_` и `-` |
| `TELEGRAM_OWNER_CHAT_IDS` | необязательно: chat id через запятую, получают все уведомления. Лучше подключать людей в админке |
| `SESSION_SECRET` | уже задан (шаг 4): им подписываются ссылки подключения сотрудников |
| `CRON_SECRET` | уже задан: задача `telegram-notifications` досылает очередь |
| `APP_URL` | `https://…`: кнопка «Открыть заказ» в сообщении. Адреса `http://localhost` Telegram не принимает, поэтому локально кнопки нет |

Быстрый путь: если токен и имя бота уже есть в локальном `.env`, выполните `npm run telegram:production` (с другим доменом: `npm run telegram:production -- https://домен`). Команда сохранит переменные на Vercel, обновит сайт, зарегистрирует webhook и подключит владельца, чей Telegram уже подключён в локальной копии. Ниже то же вручную.

1. @BotFather → `/newbot` (или `/token` для существующего бота). Сохраните токен (`TELEGRAM_BOT_TOKEN`) и имя бота без @ (`TELEGRAM_BOT_USERNAME`).
2. Придумайте `TELEGRAM_WEBHOOK_SECRET`.
3. После деплоя зарегистрируйте webhook:

```bash
curl -s "https://api.telegram.org/bot<TOKEN>/setWebhook" \
  -d "url=https://nadisosman.uz/api/telegram/webhook" \
  -d "secret_token=<TELEGRAM_WEBHOOK_SECRET>" \
  -d 'allowed_updates=["message"]'
```

4. Админка → Магазин → Telegram-уведомления: подключите сотрудников по ссылке или по chat id, который бот присылает на `/id`. Подробно — [ADMIN.md](ADMIN.md#telegram-уведомления-сотрудникам). Нажмите «Отправить тестовое сообщение».

Без webhook (например, локально) chat id можно узнать так: напишите боту `/start`, откройте `https://api.telegram.org/bot<TOKEN>/getUpdates` и найдите `"chat":{"id":…}`. Пока webhook зарегистрирован, `getUpdates` не работает.

Оплата идёт в личный чат менеджера `@nadisosman` (`TELEGRAM_MANAGER_USERNAME`). Бот для этого не нужен.

## 6. Meta (Facebook / Instagram)

- Pixel: `NEXT_PUBLIC_META_PIXEL_ID`. Скрипт загружается только после согласия посетителя на cookie.
- Каталог: Commerce Manager → Каталог → Источники данных → Запланированный фид → `https://nadisosman.uz/api/feeds/meta?locale=ru` (ежедневно).

## 7. Проверка после деплоя

- [ ] Главная открывается на `/ru`, `/uz`, `/en`; работают `robots.txt` и `sitemap.xml`
- [ ] Вход в `/admin` под владельцем; создан хотя бы один сотрудник-менеджер
- [ ] Товар создан, фото загружено (видно WebP-копии), остатки заданы, статус «Активен»
- [ ] Тестовый заказ: номер `NDS-2026-…`, кнопка Telegram открывает чат @nadisosman с текстом заказа
- [ ] Владелец и подключённые сотрудники получили уведомление о заказе в Telegram (Магазин → Telegram-уведомления → журнал: «доставлено»)
- [ ] Подтверждение оплаты в админке; заказ появился в выручке на Dashboard
- [ ] `vercel schedules list` показывает все три задачи
- [ ] Юридические тексты (оферта, политика конфиденциальности, возврат) заменены реальными в Контент → Страницы
