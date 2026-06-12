/** In-memory реализации портов для тестов. */
import type { KeyValueStore, NewUserInput, UserRecord, UserStore } from '@taroth/core';

export function memoryKv(now: () => Date = () => new Date()): KeyValueStore & {
  dump(): Map<string, string>;
} {
  const data = new Map<string, { value: string; expiresAt: number }>();
  const alive = (k: string) => {
    const e = data.get(k);
    if (!e) return null;
    if (e.expiresAt <= now().getTime()) {
      data.delete(k);
      return null;
    }
    return e;
  };
  return {
    async get(key) {
      return alive(key)?.value ?? null;
    },
    async set(key, value, ttlSeconds) {
      data.set(key, { value, expiresAt: now().getTime() + ttlSeconds * 1000 });
    },
    async incr(key, ttlSeconds) {
      const e = alive(key);
      const next = e ? Number(e.value) + 1 : 1;
      data.set(key, {
        value: String(next),
        expiresAt: e ? e.expiresAt : now().getTime() + ttlSeconds * 1000,
      });
      return next;
    },
    dump() {
      return new Map([...data.entries()].map(([k, v]) => [k, v.value]));
    },
  };
}

export function memoryUsers(): UserStore & { all(): UserRecord[] } {
  const users = new Map<bigint, UserRecord>();
  return {
    async findById(id) {
      return users.get(id) ?? null;
    },
    async create(input: NewUserInput & { referralCode: string }) {
      const rec: UserRecord = {
        id: input.id,
        referralCode: input.referralCode,
        referrerId: input.referrerId ?? null,
        tosAcceptedAt: null,
      };
      users.set(input.id, rec);
      return rec;
    },
    async setTosAccepted(id, at) {
      const u = users.get(id);
      if (u) users.set(id, { ...u, tosAcceptedAt: at });
    },
    all() {
      return [...users.values()];
    },
  };
}
