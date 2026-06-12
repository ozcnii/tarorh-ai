import { describe, expect, it } from 'vitest';
import {
  CalcService,
  EPHEMERAL_TTL_SECONDS,
  LimitsService,
  ProfileService,
  TelegramThrottler,
  ephemeralCalcKey,
  parseRefPayload,
  referralCodeFor,
} from '@taroth/core';
import { memoryKv, memoryUsers } from './helpers.js';

const NOW = new Date('2026-06-12T10:00:00Z');
const fixedClock = () => NOW;

describe('ProfileService: реферальная атрибуция и идемпотентность', () => {
  it('новый пользователь с валидным ref_X получает referrerId (реферер существует)', async () => {
    const users = memoryUsers();
    const profile = new ProfileService(users, fixedClock);
    await profile.ensureUser({ id: 42n });
    const { user, created } = await profile.ensureUser({ id: 100n }, 'ref_42');
    expect(created).toBe(true);
    expect(user.referrerId).toBe(42n);
  });

  it('несуществующий реферер → атрибуции нет (без ошибки)', async () => {
    const profile = new ProfileService(memoryUsers(), fixedClock);
    const { user } = await profile.ensureUser({ id: 100n }, 'ref_999');
    expect(user.referrerId).toBeNull();
  });

  it('самоприглашение игнорируется', async () => {
    const profile = new ProfileService(memoryUsers(), fixedClock);
    const { user } = await profile.ensureUser({ id: 42n }, 'ref_42');
    expect(user.referrerId).toBeNull();
  });

  it('повторный ensureUser идемпотентен и НЕ перезаписывает атрибуцию', async () => {
    const users = memoryUsers();
    const profile = new ProfileService(users, fixedClock);
    await profile.ensureUser({ id: 42n });
    await profile.ensureUser({ id: 100n }, 'ref_42');
    const { user, created } = await profile.ensureUser({ id: 100n }, 'ref_42');
    expect(created).toBe(false);
    expect(user.referrerId).toBe(42n);
    // существующий юзер пришёл по чужой ссылке — атрибуция не меняется
    await profile.ensureUser({ id: 7n });
    const again = await profile.ensureUser({ id: 100n }, 'ref_7');
    expect(again.user.referrerId).toBe(42n);
  });

  it('acceptTos ставит метку времени из clock', async () => {
    const users = memoryUsers();
    const profile = new ProfileService(users, fixedClock);
    await profile.ensureUser({ id: 1n });
    await profile.acceptTos(1n);
    expect((await users.findById(1n))?.tosAcceptedAt).toEqual(NOW);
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

describe('CalcService: эфемерное хранение (decisions §4.1)', () => {
  it('расчёт сохраняется в KV с TTL 24 ч и пропадает после', async () => {
    let t = NOW.getTime();
    const clock = () => new Date(t);
    const kv = memoryKv(clock);
    const calc = new CalcService(kv, clock);
    const m = await calc.performEphemeralCalc(1n, { day: 21, month: 3, year: 1995 });
    expect(m.base.E).toBe(6);
    const key = ephemeralCalcKey(1n, { day: 21, month: 3, year: 1995 });
    expect(JSON.parse((await kv.get(key))!).base.A).toBe(21);
    t += (EPHEMERAL_TTL_SECONDS + 1) * 1000; // сутки спустя
    expect(await kv.get(key)).toBeNull();
  });

  it('невалидная дата пробрасывает доменную ошибку и ничего не пишет', async () => {
    const kv = memoryKv();
    const calc = new CalcService(kv, () => NOW);
    await expect(
      calc.performEphemeralCalc(1n, { day: 31, month: 2, year: 2000 }),
    ).rejects.toThrowError(/февраля|диапазона/);
    expect(kv.dump().size).toBe(0);
  });
});

describe('LimitsService: 30 запросов в минуту', () => {
  it('31-й запрос в окне отклоняется, новое окно — снова можно', async () => {
    let t = NOW.getTime();
    const clock = () => new Date(t);
    const limits = new LimitsService(memoryKv(clock), clock);
    for (let i = 0; i < 30; i++) expect(await limits.allowUserRequest(5n)).toBe(true);
    expect(await limits.allowUserRequest(5n)).toBe(false);
    expect(await limits.allowUserRequest(6n)).toBe(true); // другой юзер не страдает
    t += 61_000;
    expect(await limits.allowUserRequest(5n)).toBe(true);
  });
});

describe('TelegramThrottler (≤25 msg/с)', () => {
  it('первые 25 уходят сразу, 26-я ждёт следующую секунду; порядок сохраняется', async () => {
    let t = NOW.getTime();
    const clock = () => new Date(t);
    const kv = memoryKv(clock);
    const sleeps: number[] = [];
    const sleep = async (ms: number) => {
      sleeps.push(ms);
      t += ms; // «время проходит»
    };
    const throttler = new TelegramThrottler(kv, clock, sleep, 25);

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
    const clock = () => new Date(t);
    const kv = memoryKv(clock); // общий «Redis»
    const sleep = async (ms: number) => {
      t += ms;
    };
    const a = new TelegramThrottler(kv, clock, sleep, 25);
    const b = new TelegramThrottler(kv, clock, sleep, 25);
    for (let i = 0; i < 13; i++) await a.acquire();
    for (let i = 0; i < 12; i++) await b.acquire();
    const before = t;
    await b.acquire(); // 26-й суммарный — должен подождать
    expect(t).toBeGreaterThan(before);
  });
});
