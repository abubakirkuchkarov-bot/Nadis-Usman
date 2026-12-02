# База данных

PostgreSQL + Prisma 7. Схема находится в `prisma/schema.prisma`, миграции в `prisma/migrations/`, подключение настраивается в `prisma.config.ts` (драйвер `@prisma/adapter-pg`).

## Основные таблицы

| Группа | Таблицы |
|---|---|
| Каталог | `Category` (дерево), `Product` (SKU, RU/UZ/EN), `ProductVariant` (цвет × размер, свой SKU и остаток), `Color`, `Size`, `ProductImage`, `PhotoInboxItem` (фото в Фотостудии, ещё не расставленные), `Collection`, `ProductRecommendation` |
| Склад | `InventoryMovement` — каждое изменение остатка с причиной, автором и остатком после |
| Заказы | `Order` (снимок адреса, цен, UTM), `OrderItem` (снимок товара), `OrderStatusHistory`, `OrderCounter` (нумерация), `Payment` |
| Клиенты | `Customer` (гость или аккаунт, объединение по телефону), `Address`, `CustomerInteraction`, `CustomerSession`, `WishlistItem`, `Cart` |
| Маркетинг | `PromoCode`, `PromoRedemption`, `LoyaltyTransaction`, `StockNotification`, `Subscriber`, `TelegramSubscriber`, `Banner`, `ContentBlock`, `InstagramPost` |
| Доставка | `ShippingCountry`, `ShippingRegion` |
| Система | `StaffUser`, `StaffSession`, `AuditLog`, `Setting`, `NotificationLog`, `RateLimit` |

## Гарантии целостности

- Ограничения `CHECK` в базе: остаток ≥ 0, количество > 0, бонусы ≥ 0, `usedCount` ≤ `usageLimit`. Даже ошибка в коде не может увести остаток в минус.
- Списание остатка выполняется условным `UPDATE … WHERE stock >= qty` внутри транзакции заказа. Варианты блокируются в фиксированном порядке, поэтому одновременные заказы не создают дедлоков и не дают перепродажи. Это проверяет тест на 12 параллельных оформлений.
- Номер заказа выдаётся атомарным upsert счётчика по году: `NDS-2026-00001`, без пропусков и дублей.
- Удалить товар, который уже есть в заказах, нельзя — он переносится в архив. Заказы хранят снимок названия, SKU, цены и цвета.

## Миграции

```bash
npm run db:migrate                       # применить (dev и production)
npx prisma migrate dev --name <name>     # создать новую миграцию после правки schema.prisma (только разработка)
npx prisma migrate status                # что применено
```

В production миграции применяются **вручную перед деплоем** (см. [DEPLOY.md](DEPLOY.md)), а не во время сборки на Vercel. Так preview-сборки не меняют рабочую базу.

## Начальные данные

- `npm run db:seed` можно запускать повторно: существующие записи не перезаписываются, владелец создаётся, только если его ещё нет.
- `npm run seed:demo` добавляет демо-товары `NDS-DEMO-*`, `-- --remove` их удаляет.

## Резервные копии

Облачные провайдеры (Neon, Supabase, Railway) делают бэкапы сами — включите point-in-time recovery в их панели. Ручной дамп (ключи пишите **до** адреса базы: на Windows `pg_dump` не принимает их после):

```bash
pg_dump --format=custom --file=nadisosman-$(date +%F).dump --dbname "$DATABASE_URL"
```

Восстанавливайте сначала в **новую пустую** базу, а не поверх рабочей:

```bash
createdb nadisosman_restore            # или новая база / ветка у провайдера
pg_restore --clean --if-exists --no-owner --dbname "postgresql://…/nadisosman_restore" nadisosman-2026-12-01.dump
```

Проверьте восстановленную копию: число заказов, вариантов, сумма остатков и `npx prisma migrate status` с её адресом должны совпадать с исходной. Только после этого переключайте `DATABASE_URL`. Дамп содержит телефоны и адреса клиентов: храните его зашифрованным и не кладите в git.

Процедура проверена на локальной базе: дамп → восстановление в отдельную базу → совпали заказы, варианты, сумма остатков, движения склада, запись миграции и все 5 ограничений `CHECK`.

Фото хранятся отдельно, в S3/R2 (`originals/` — исходники, `public/` — WebP-копии). Для бакета тоже включите версионирование или бэкап.

## Тестовая база

`TEST_DATABASE_URL` должна указывать на **отдельную** базу, в имени которой есть `test` (например, `nadisosman_test`). Тесты подключаются только к ней и очищают её (TRUNCATE). Запуск прерывается, если переменная не задана, совпадает с `DATABASE_URL`, имя базы не содержит `test` или тесты запущены внутри Vercel.

E2E-тесты (`npm run test:e2e`) работают только с локальным приложением и локальной базой. Удалённый адрес разрешается переменной `E2E_ALLOW_REMOTE=1` и только для одноразовой тестовой копии.
