# 00. Каркас монорепо + CI + Docker Compose

> Статус: план 📝 утверждён · код ✅ · review ✅ (11.06.2026, находки исправлены)
> Зависит от: — · Пакеты: все (скелет)

## Цель
Рабочий фундамент: pnpm workspaces, TypeScript project references, ESLint/Prettier, Vitest, Docker Compose (postgres:16, redis:7 c AOF everysec), GitHub Actions (lint → typecheck → test → build), `.env.example`.

## Скоуп
- Структура `apps/* packages/*` по system-design §3, пустые пакеты с типами и сборкой.
- Валидация env zod-схемой на старте каждого процесса (`BOT_MODE`, `BOT_TOKEN`, `DATABASE_URL`, `REDIS_URL`, `STORAGE_DRIVER`, `ADMIN_IDS`, `BOT_NAME`).
- Compose: pg, redis, healthchecks; профили dev/prod.
- Не входит: деплой на сервер (отдельно при появлении сервера).

## Шаги
1. pnpm init + workspaces + tsconfig references (composite).
2. Базовые пакеты-заглушки с экспортами и тестом-смоуком.
3. ESLint/Prettier общий конфиг; vitest workspace.
4. docker-compose.yml + Makefile/скрипты (`dev`, `test`, `build`).
5. GH Actions: матрица jobs, кэш pnpm.

## Тесты (DoD)
- ✅ env-валидация: процесс падает с внятной ошибкой на каждом отсутствующем/битом ключе (негатив).
- ✅ CI зелёный на чистом клоне; `docker compose up` поднимает pg+redis с healthcheck.

## Риски
- Версии Node 22 LTS / pnpm зафиксировать (`engines`, `.nvmrc`).

## Confidence: план 95% / реализация 95%

## Дельты от плана (зафиксировано на review)
- Compose-профили dev/prod не делались: сервиса всего два и оба нужны всегда; профили появятся в фиче 24 (prod-стек).
- CI: «typecheck» и «build» — один шаг (`tsc -b`), порядок lint → build → test.
- Порты compose нестандартные 15432/16379 (5432 занят у владельца), переопределяются `PG_PORT`/`REDIS_PORT`.

## Review (11.06.2026)
Находки: dev-скрипты не грузили `.env` (починено: `tsx --env-file`), отсутствовал корневой `pnpm dev` (добавлен), README корня (добавлен), warning pnpm approve-builds для esbuild (закрыт `pnpm.onlyBuiltDependencies`). Конвейер и DoD-тесты зелёные. Остаточное: «CI на чистом клоне» подтвердится при первом пуше на GitHub.
