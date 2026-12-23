import { randomUUID } from 'crypto';
import { Redis } from 'ioredis';

export const INSTANCE = randomUUID();

export function createBus(redisUrl) {
  if (!redisUrl) {
    return {
      mode: 'local',
      instanceId: INSTANCE,
      publish() {},
      onMessage() {},
      async close() {},
      client: null,
    };
  }
  const pub = new Redis(redisUrl, { maxRetriesPerRequest: 2, lazyConnect: false });
  const sub = new Redis(redisUrl, { maxRetriesPerRequest: 2, lazyConnect: false });
  const handlers = new Set();
  sub.subscribe('krikbuzz');
  sub.on('message', (_channel, raw) => {
    let packet;
    try {
      packet = JSON.parse(raw);
    } catch {
      return;
    }
    if (packet.origin === INSTANCE) return;
    for (const handler of handlers) handler(packet.matchId, packet.message);
  });
  return {
    mode: 'redis',
    instanceId: INSTANCE,
    client: pub,
    publish(matchId, message) {
      pub.publish('krikbuzz', JSON.stringify({ origin: INSTANCE, matchId, message })).catch((err) => {
        console.error('redis publish', err.message);
      });
    },
    onMessage(handler) {
      handlers.add(handler);
    },
    async close() {
      handlers.clear();
      await Promise.allSettled([pub.quit(), sub.quit()]);
    },
  };
}

const chatHits = new Map();

export function allowLocalChat(userId, limit = 5, windowMs = 10_000) {
  const now = Date.now();
  const recent = (chatHits.get(userId) || []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    chatHits.set(userId, recent);
    return false;
  }
  recent.push(now);
  chatHits.set(userId, recent);
  return true;
}

export async function allowChat(redis, userId) {
  if (!redis) return allowLocalChat(userId);
  const key = `krikbuzz:chat:${userId}`;
  const now = Date.now();
  try {
    await redis.zadd(key, now, `${now}:${Math.random().toString(16).slice(2)}`);
    await redis.zremrangebyscore(key, 0, now - 10_000);
    const count = await redis.zcard(key);
    await redis.pexpire(key, 10_000);
    return count <= 5;
  } catch (err) {
    console.error('redis rate limit', err.message);
    return allowLocalChat(userId);
  }
}
