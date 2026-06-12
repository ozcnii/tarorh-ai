/**
 * Порты домена (DDD-light, system-design принцип №6):
 * вся инфраструктура — за интерфейсами, домен тестируется без сети/Redis/БД.
 */

/** Key-value хранилище (реализация — Redis; в тестах — in-memory). */
export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  /** set с TTL в секундах */
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
  /** атомарный инкремент; TTL выставляется при создании ключа */
  incr(key: string, ttlSeconds: number): Promise<number>;
}

export type Clock = () => Date;
export type Sleeper = (ms: number) => Promise<void>;

/** Запись пользователя — минимум, нужный домену (не вся Prisma-модель). */
export interface UserRecord {
  id: bigint;
  referralCode: string;
  referrerId: bigint | null;
  tosAcceptedAt: Date | null;
}

export interface NewUserInput {
  id: bigint;
  username?: string | undefined;
  firstName?: string | undefined;
  languageCode?: string | undefined;
  referrerId?: bigint | null;
}

/** Хранилище пользователей (реализация — Prisma; в тестах — in-memory). */
export interface UserStore {
  findById(id: bigint): Promise<UserRecord | null>;
  create(input: NewUserInput & { referralCode: string }): Promise<UserRecord>;
  setTosAccepted(id: bigint, at: Date): Promise<void>;
}
