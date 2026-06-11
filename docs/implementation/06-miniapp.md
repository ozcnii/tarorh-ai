# 06. Mini App: каркас + авторизация + экраны

> Статус: план ⬜ черновик · код ⬜ · review ⬜
> Зависит от: 03, 04 · Пакеты: miniapp, app(api), shared

## Цель
SPA по system-design §10: Vite + React + Telegram UI Kit + @telegram-apps/sdk; экраны ввода/результата/«Мои матрицы»; initData-авторизация.

## Скоуп
- api/auth: HMAC-SHA256 initData, TTL auth_date 24 ч; 401 → экран «переоткройте мини-апп».
- TanStack Query, hash-router + BackButton, MainButton на главное действие.
- Интерактивная SVG-звезда (общая геометрия с серверным шаблоном).
- Loading/error/empty на каждом экране; календарь 1900-01-01…сегодня; таймзона → PATCH профиля.
- CORS только origin Mini App; CSP на статике; кнопка «Спросить эксперта» = deep-link в бота.
- **Share to Story API** для картинки матрицы из Mini App (PRD §6.4); fallback — обычный share-диалог.

## Тесты (DoD)
- ✅ auth-негативы: битая подпись, чужой bot token, просроченный auth_date, replay → 401.
- ✅ Контракты: zod-схемы shared в клиенте и сервере; tsc ловит рассинхрон.
- ✅ Компонентные: экран ввода (валидация), результат (рендер позиций), пустое состояние «Мои матрицы» с CTA.
- ✅ Негатив: API 500/timeout → error-состояние с ретраем, не белый экран.
- ✅ Share to Story недоступен (старый клиент) → fallback на share-диалог без ошибки.

## Confidence: план 88% / реализация 85%
