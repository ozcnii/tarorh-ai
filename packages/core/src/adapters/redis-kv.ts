/** Redis-реализация KeyValueStore (ioredis). Используется app и worker. */
import type { Redis } from 'ioredis';
import type { KeyValueStore } from '../ports.js';

export function createRedisKv(redis: Redis): KeyValueStore {
  return {
    async get(key) {
      return redis.get(key);
    },
    async set(key, value, ttlSeconds) {
      await redis.set(key, value, 'EX', ttlSeconds);
    },
    async incr(key, ttlSeconds) {
      const count = await redis.incr(key);
      if (count === 1) await redis.expire(key, ttlSeconds);
      return count;
    },
  };
}
