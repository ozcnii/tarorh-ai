import { describe, expect, it } from 'vitest';
import {
  EPHEMERAL_TTL_SECONDS,
  allowUserRequest,
  createTelegramThrottler,
  ensureUser,
  ephemeralCalcKey,
  parseRefPayload,
  performEphemeralCalc,
  referralCodeFor,
} from '@taroth/core';
import { memoryKv, memoryUsers } from './helpers.js';

const NOW = new Date('2026-06-12T10:00:00Z');

describe('profile: реферальная атрибуция и идемпотентность', () => {
  it('новый пользователь с валидным ref_X получает referrerId (реферер существует)', async () => {
    const users = memoryUsers();
    await ensureUser(users, { id: 42n });
    const { user, created } = await ensureUser(users, { id: 100n }, 'ref_42');
    expect(created).toBe(true);
    expect(user.referrerId).toBe(42n);
  });

  it('несуществующий реферер → атрибуции нет (без ошибки)', async () => {
    const users = memoryUsers();
    const { user } = await ensureUser(users, { id: 100n }, 'ref_999');
    expect(user.referrerId).toBeNull();
  });

  it('самоприглашение игнорируется', async () => {
    const users = memoryUsers();
    const { user } = await ensureUser(users, { id: 42n }, 'ref_42');
    expect(user.referrerId).toBeNull();
  });

  it('повторный ensureUser идемпотентен и НЕ перезаписывает атрибуцию', async () => {
    const users = memoryUsers();
    await ensureUser(users, { id: 42n });
    await ensureUser(users, { id: 100n }, 'ref_42');
    const { user, created } = await ensureUser(users, { id: 100n }, 'ref_42');
    expect(created).toBe(false);
    expect(user.referrerId).toBe(42n);
    // существующий юзер пришёл по чужой ссылке — атрибуция не меняется
    await ensureUser(users, { id: 7n });
    const again = await ensureUser(users, { id: 100n }, 'ref_7');
    expect(again.user.referrerId).toBe(42n);
  });

  it.each([
    ['ref_abc', null],
    ['gift_XYZ', null],
    ['', null],
    [undefined, null],
    ['ref_42', 42n],
    [' ref_42 ', 42n],
  ])('parseRefPayload(%j) → %s', (payload, expected) => {
    expect(parseRefPayload(payload as string | undefined)).toBe(expected);
  });

  it('referralCode детерминирован', () => {
    expect(referralCodeFor(100n)).toBe(referralCodeFor(100n));
  });
});

describe('calc: эфемерное хранение (decisions §4.1)', () => {
  it('расчёт сохраняется в KV с TTL 24 ч и пропадает после', async () => {
    let t = NOW.getTime();
    const now = () => new Date(t);
    const kv = memoryKv(now);
    const m = await performEphemeralCalc({ kv, now }, 1n, { day: 21, month: 3, year: 1995 });
    expect(m.base.E).toBe(6);
    const key = ephemeralCalcKey(1n, { day: 21, month: 3, year: 1995 });
    expect(JSON.parse((await kv.get(key))!).base.A).toBe(21);
    t += (EPHEMERAL_TTL_SECONDS + 1) * 1000; // сутки спустя
    expect(await kv.get(key)).toBeNull();
  });

  it('невалидная дата пробрасывает доменную ошибку и ничего не пишет', async () => {
    const kv = memoryKv();
    await expect(
      performEphemeralCalc({ kv, now: () => NOW }, 1n, { day: 31, month: 2, year: 2000 }),
    ).rejects.toThrowError(/февраля|диапазона/);
    expect(kv.dump().size).toBe(0);
  });
});

describe('limits: 30 запросов в минуту', () => {
  it('31-й запрос в окне отклоняется, новое окно — снова можно', async () => {
    let t = NOW.getTime();
    const now = () => new Date(t);
    const kv = memoryKv(now);
    const deps = { kv, now };
    for (let i = 0; i < 30; i++) expect(await allowUserRequest(deps, 5n)).toBe(true);
    expect(await allowUserRequest(deps, 5n)).toBe(false);
    expect(await allowUserRequest(deps, 6n)).toBe(true); // другой юзер не страдает
    t += 61_000;
    expect(await allowUserRequest(deps, 5n)).toBe(true);
  });
});

describe('троттлер исходящих в Telegram (≤25 msg/с)', () => {
  it('первые 25 уходят сразу, 26-я ждёт следующую секунду; порядок сохраняется', async () => {
    let t = NOW.getTime();
    const now = () => new Date(t);
    const kv = memoryKv(now);
    const sleeps: number[] = [];
    const sleep = async (ms: number) => {
      sleeps.push(ms);
      t += ms; // «время проходит»
    };
    const throttler = createTelegramThrottler({ kv, now, sleep }, 25);

    const order: number[] = [];
    await Promise.all(
      Array.from({ length: 27 }, (_, i) => throttler.acquire().then(() => order.push(i))),
    );
    expect(order).toEqual([...order].sort((a, b) => a - b)); // FIFO
    expect(sleeps.length).toBeGreaterThanOrEqual(1); // 26-я и 27-я ждали
    expect(sleeps[0]).toBeLessThanOrEqual(1000);
  });

  it('счётчик общий по ключу секунды — два троттлера (app+worker) делят лимит', async () => {
    let t = NOW.getTime();
    const now = () => new Date(t);
    const kv = memoryKv(now); // общий «Redis»
    const sleep = async (ms: number) => {
      t += ms;
    };
    const a = createTelegramThrottler({ kv, now, sleep }, 25);
    const b = createTelegramThrottler({ kv, now, sleep }, 25);
    for (let i = 0; i < 13; i++) await a.acquire();
    for (let i = 0; i < 12; i++) await b.acquire();
    const before = t;
    await b.acquire(); // 26-й суммарный — должен подождать
    expect(t).toBeGreaterThan(before);
  });
});
