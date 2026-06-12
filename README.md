# taroth-ai

Telegram-бот «Матрица Судьбы»: расчёт по методике Ладини (22 аркана), Mini App, подписки через Telegram Stars.

## Требования

- Node.js 22 (`.nvmrc`), pnpm 10, Docker

## Быстрый старт

```bash
cp .env.example .env        # заполнить BOT_TOKEN (бот от @BotFather)
pnpm install
pnpm dev                    # поднимает pg+redis (порты 15432/16379) и app+worker в watch-режиме
pnpm test                   # тесты
pnpm check                  # полный конвейер: lint → build → test
```

Порты compose переопределяются через `PG_PORT` / `REDIS_PORT`, если заняты.

## Локальная проверка бота

**Основной способ — polling (дефолт), туннели не нужны:** `BOT_MODE=polling` в `.env`,
`pnpm dev` → бот онлайн, пишите ему в Telegram. Webhook для локальной разработки не требуется.

⚠️ Polling-инстанс может быть только **один**: второй упадёт с `409 Conflict`.
Если бот «не отвечает» или падает на старте — проверьте, не запущен ли он уже:
`ps aux | grep 'tsx --env-file'`, остановить всё: `pkill -f "tsx --env-file"`.

**Webhook-режим** нужен только на staging/prod. Его механика (приём апдейтов, проверка
`secret_token`) покрыта тестами без Telegram (`apps/app/test/webhook.test.ts`). Если нужно
прогнать его локально против настоящего Telegram — поднимите туннель:

```bash
cloudflared tunnel --url http://localhost:8080   # бесплатно, без регистрации (или ngrok)
# в .env: BOT_MODE=webhook, WEBHOOK_URL=https://<выданный-адрес>, WEBHOOK_SECRET=<строка>
pnpm dev
```

Проверить защиту вебхука руками:

```bash
curl -s -o /dev/null -w '%{http_code}\n' -X POST localhost:8080/telegram/webhook \
  -H 'content-type: application/json' -d '{"update_id":1}'        # 401 — без секрета
curl -s -o /dev/null -w '%{http_code}\n' -X POST localhost:8080/telegram/webhook \
  -H 'content-type: application/json' \
  -H "x-telegram-bot-api-secret-token: $WEBHOOK_SECRET" -d '{"update_id":1}'   # 200
```

## Структура

```
apps/        app (бот+API), worker (очереди+cron), miniapp (фронтенд)
packages/    matrix (ядро расчёта), core (домен), db, llm, payments, storage, render, shared
docs/        вся проектная документация
```

## Документация

Вход для агентных сессий — [CLAUDE.md](CLAUDE.md). Иерархия истины: [docs/decisions.md](docs/decisions.md) (главнее PRD) → [docs/algorithm.md](docs/algorithm.md) → [docs/system-design.md](docs/system-design.md) → [docs/implementation/](docs/implementation/README.md) (трекер фич и deep plan'ы).
