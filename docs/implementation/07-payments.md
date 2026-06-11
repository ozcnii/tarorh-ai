# 07. Платежи Stars + тарифы + read-only + напоминания

> Статус: план ⬜ черновик · код ⬜ · review ⬜
> Зависит от: 02, 03 · Пакеты: payments, core(subscription, limits, notifications)

## Цель
StarsGateway за интерфейсом PaymentGateway; тарифы Light/Pro/Premium (цены decisions Б2); read-only при истечении; напоминания −3/0/+3.

## Скоуп
- Инвойсы из чата и из Mini App (`openInvoice`, ≤3 тапа — PRD AC); `pre_checkout_query` < 10 с, сверка суммы с серверными константами.
- `successful_payment` идемпотентно (externalId) → Payment → SubscriptionPeriod от max(now, expiresAt).
- Запрет покупки тарифа ниже активного (§11.4); **миграция эфемерных расчётов из Redis в Matrix после оплаты**.
- Read-only: единая точка enforcement в core/subscription (guard для bot и api).
- **Лимиты сохранений матриц**: Free — 0 (эфемерно), Light — 20, Pro/Premium — безлимит; превышение → paywall (PRD AC).
- Напоминания: ежедневный cron; история платежей в боте/Mini App (PRD AC).
- Refund (админ): Payment→REFUNDED + аннулирование периода.

## Тесты (DoD)
- ✅ Повторный successful_payment → один Payment/период; конкурентные вебхуки (advisory lock).
- ✅ Даунгрейд при активном Pro → отказ с объяснением; апгрейд → период от expiresAt.
- ✅ Read-only: истёкшая подписка — чтение да, сохранение/создание → paywall; после продления всё открывается.
- ✅ Миграция расчётов: до/после оплаты, протухший Redis-ключ (graceful).
- ✅ Refund аннулирует период; повторный refund — идемпотентен.
- ✅ Лимит сохранений: 21-я матрица на Light → paywall; удаление освобождает слот; Pro — безлимит.

## Риски
- Поведение Stars-инвойсов со скидками — проверка на тестовом боте (residual risk дизайна).

## Confidence: план 88% / реализация 82%
