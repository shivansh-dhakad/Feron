import { Redis } from "ioredis";

export function createRedis(url: string): Redis {
  return new Redis(url, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    // Offline queue stays enabled so a PING issued while the client is still connecting waits for
    // the connection instead of failing. Probe timeouts bound the wait.
    connectTimeout: 2_000,
    retryStrategy: (times) => (times > 3 ? null : Math.min(times * 200, 1_000)),
  });
}
