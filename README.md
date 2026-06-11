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
pnpm ci                     # полный конвейер: lint → build → test
```

Порты compose переопределяются через `PG_PORT` / `REDIS_PORT`, если заняты.

## Структура

```
apps/        app (бот+API), worker (очереди+cron), miniapp (фронтенд)
packages/    matrix (ядро расчёта), core (домен), db, llm, payments, storage, render, shared
docs/        вся проектная документация
```

## Документация

Вход для агентных сессий — [CLAUDE.md](CLAUDE.md). Иерархия истины: [docs/decisions.md](docs/decisions.md) (главнее PRD) → [docs/algorithm.md](docs/algorithm.md) → [docs/system-design.md](docs/system-design.md) → [docs/implementation/](docs/implementation/README.md) (трекер фич и deep plan'ы).
