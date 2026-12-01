# Установка и запуск локально

## Требования

- Node.js 22 или новее (проверено на 24), npm 10+
- PostgreSQL 15+ (локально или облачный)
- Windows, macOS или Linux

## 1. Зависимости

```bash
npm install
```

`postinstall` сам генерирует Prisma-клиент в `src/generated/prisma`.

npm 11 спрашивает разрешение на install-скрипты. Разрешите `prisma`, `@prisma/engines` и `esbuild` (уже перечислены в `allowScripts` в package.json):

```bash
npm install-scripts approve
```

## 2. База данных

Нужны две базы: рабочая и тестовая. Тестовую `npm test` полностью очищает.

```sql
CREATE DATABASE nadisosman;
CREATE DATABASE nadisosman_test;
```

Если PostgreSQL не установлен, можно поднять отдельный кластер прямо в проекте (папка `.local/` в git не попадает):

```bash
initdb -D .local/pgdata -U nadis --auth=trust
pg_ctl -D .local/pgdata -o "-p 5544" -l .local/pg.log start
createdb -h 127.0.0.1 -p 5544 -U nadis nadisosman
createdb -h 127.0.0.1 -p 5544 -U nadis nadisosman_test
```

## 3. Переменные окружения

```bash
cp .env.example .env
```

Минимум для разработки:

| Переменная | Пример |
|---|---|
| `DATABASE_URL` | `postgresql://nadis@127.0.0.1:5544/nadisosman` |
| `TEST_DATABASE_URL` | `postgresql://nadis@127.0.0.1:5544/nadisosman_test` |
| `APP_URL` | `http://localhost:3000` |
| `SESSION_SECRET` | длинная случайная строка: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` |
| `CRON_SECRET` | случайная строка от 16 символов |
| `OWNER_EMAIL`, `OWNER_PASSWORD` | вход владельца в `/admin` (пароль: от 10 символов, буквы и цифры) |
| `STORAGE_DRIVER` | `local` — фото сохраняются в `.local/storage` |

Остальное (Telegram-бот, S3, GA4, Pixel) можно оставить пустым. Без бота уведомления не отправляются, а записываются в журнал со статусом `SKIPPED`. Аналитика без ID не подключается.

## 4. Таблицы и начальные данные

```bash
npm run db:migrate     # таблицы и ограничения (остаток ≥ 0 и т. п.)
npm run db:seed        # категории (включая «Намазники»), цвета, размеры, доставка по Узбекистану, тексты страниц, владелец
npm run seed:demo      # необязательно: демо-товары NDS-DEMO-* с картинками-заглушками
```

Демо-товары удаляются командой `npm run seed:demo -- --remove`. В production демо-скрипт не запускается.

## 5. Запуск

```bash
npm run dev
```

- Магазин: http://localhost:3000 (редирект на `/ru`, `/uz` или `/en` по cookie и языку браузера)
- Админка: http://localhost:3000/admin

## 6. Проверки

```bash
npm run lint
npm run typecheck
npm test                 # unit + integration
npm run test:e2e         # e2e; при первом запуске: npx playwright install chromium
npm run build
```

`npm test` работает только с базой из `TEST_DATABASE_URL`, в имени которой есть `test`, и полностью её очищает.

e2e-тесты создают реальные заказы в базе `DATABASE_URL` (они потом отменятся по таймеру резерва). Поэтому они запускаются только с локальным приложением и локальной базой: на удалённый адрес конфигурация откажется.
