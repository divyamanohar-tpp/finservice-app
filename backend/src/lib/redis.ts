import { Redis } from "ioredis";

const url = process.env.REDIS_URL ?? "redis://127.0.0.1:6379";

let client: Redis | null = null;

export function getRedis(): Redis | null {
  if (process.env.DISABLE_REDIS === "true") return null;
  if (!client) {
    try {
      client = new Redis(url, { maxRetriesPerRequest: null });
    } catch {
      client = null;
    }
  }
  return client;
}
