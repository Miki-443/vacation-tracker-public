import type { Redis } from "ioredis";

export class DistributedLock {
  constructor(private readonly redis: Redis) {}

  async tryAcquire(lockKey: string, ttlMs: number, ownerToken: string): Promise<boolean> {
    const result = await this.redis.set(lockKey, ownerToken, "PX", ttlMs, "NX");
    return result === "OK";
  }

  async release(lockKey: string, ownerToken: string): Promise<void> {
    const script = `
      if redis.call("GET", KEYS[1]) == ARGV[1] then
        return redis.call("DEL", KEYS[1])
      end
      return 0
    `;
    await this.redis.eval(script, 1, lockKey, ownerToken);
  }
}

