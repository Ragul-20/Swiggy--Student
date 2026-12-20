interface Bucket {
  count: number;
  resetAt: number;
}

const memoryBuckets = new Map<string, Bucket>();
const activeRedisKeys = new Set<string>();

function resolveRedisRestConfig(): { baseUrl: string; token: string } | null {
  const restUrl = process.env.REDIS_REST_URL?.trim();
  const restToken = process.env.REDIS_REST_TOKEN?.trim();
  if (restUrl && restToken && restUrl.startsWith('https://')) {
    return { baseUrl: restUrl.replace(/\/+$/, ''), token: restToken };
  }

  // Also parse Upstash REDIS_URL (including optional `redis-cli --tls -u ` prefix)
  const rawRedisUrl = process.env.REDIS_URL?.trim();
  if (!rawRedisUrl) return null;
  const urlMatch = rawRedisUrl.match(/rediss?:\/\/[^\s"']+/i);
  if (!urlMatch) return null;
  try {
    const parsed = new URL(urlMatch[0]);
    if (parsed.hostname.endsWith('.upstash.io') && parsed.password) {
      return {
        baseUrl: `https://${parsed.hostname}`,
        token: decodeURIComponent(parsed.password),
      };
    }
  } catch {
    // Ignore malformed REDIS_URL and fall back cleanly
  }
  return null;
}

export function isRedisConfigured(): boolean {
  return Boolean(resolveRedisRestConfig() || process.env.REDIS_URL?.trim());
}

let cachedRedisHealth: { checkedAt: number; connected: boolean } | null = null;

export async function checkRedisConnectionHealth(force = false): Promise<{
  configured: boolean;
  connected: boolean;
}> {
  const configured = isRedisConfigured();
  const cfg = resolveRedisRestConfig();
  if (!configured || !cfg) {
    return { configured, connected: false };
  }
  if (!force && cachedRedisHealth && Date.now() - cachedRedisHealth.checkedAt < 10_000) {
    return { configured: true, connected: cachedRedisHealth.connected };
  }
  try {
    const res = await fetch(`${cfg.baseUrl}/ping`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.token}` },
      signal: AbortSignal.timeout(1200),
    });
    const data = res.ok ? ((await res.json()) as { result?: string }) : null;
    const connected = Boolean(res.ok && String(data?.result || '').toUpperCase() === 'PONG');
    cachedRedisHealth = { checkedAt: Date.now(), connected };
    return { configured: true, connected };
  } catch {
    cachedRedisHealth = { checkedAt: Date.now(), connected: false };
    return { configured: true, connected: false };
  }
}

/**
 * Distributed Upstash/Redis REST increment with expiry when configured,
 * falling back cleanly to the in-process sliding window store on error or local mode.
 */
async function checkRedisRateLimit(
  key: string,
  limit: number,
  windowMs: number
): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number } | null> {
  const cfg = resolveRedisRestConfig();
  if (!cfg) return null;
  const windowSec = Math.max(1, Math.ceil(windowMs / 1000));
  const redisKey = `rl:swiggy_student:${key}`;
  activeRedisKeys.add(redisKey);

  try {
    const res = await fetch(`${cfg.baseUrl}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        ['INCR', redisKey],
        ['EXPIRE', redisKey, String(windowSec), 'NX'],
        ['TTL', redisKey],
      ]),
      signal: AbortSignal.timeout(1200),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Array<{ result?: number }>;
    const count = Number(data?.[0]?.result || 1);
    const ttl = Math.max(1, Number(data?.[2]?.result || windowSec));
    if (count > limit) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: ttl,
      };
    }
    return {
      allowed: true,
      remaining: Math.max(0, limit - count),
      retryAfterSeconds: 0,
    };
  } catch {
    return null;
  }
}

export function checkRateLimit(
  key: string,
  limit = 60,
  windowMs = 60_000
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const now = Date.now();
  const current = memoryBuckets.get(key);

  if (!current || current.resetAt <= now) {
    memoryBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: limit - 1, retryAfterSeconds: 0 };
  }

  if (current.count >= limit) {
    const retryAfterSeconds = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  current.count += 1;
  return { allowed: true, remaining: limit - current.count, retryAfterSeconds: 0 };
}

export async function enforceRateLimit(
  bucketName: string,
  keys: string[],
  limit = 60,
  windowMs = 60_000
): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }> {
  let worst = { allowed: true, remaining: limit, retryAfterSeconds: 0 };
  for (const k of keys) {
    if (!k) continue;
    const fullKey = `${bucketName}:${k}`;
    const remote = await checkRedisRateLimit(fullKey, limit, windowMs);
    const result = remote ?? checkRateLimit(fullKey, limit, windowMs);
    if (!result.allowed) {
      return result;
    }
    if (result.remaining < worst.remaining) {
      worst = result;
    }
  }
  return worst;
}

export async function clearRateLimitBuckets(): Promise<void> {
  memoryBuckets.clear();
  const cfg = resolveRedisRestConfig();
  if (!cfg || activeRedisKeys.size === 0) {
    activeRedisKeys.clear();
    return;
  }
  const keys = Array.from(activeRedisKeys);
  activeRedisKeys.clear();
  try {
    await fetch(`${cfg.baseUrl}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([['DEL', ...keys]]),
      signal: AbortSignal.timeout(1500),
    });
  } catch {
    // Ignore cleanup errors during local demo reset
  }
}

export function extractClientKey(
  headers: Record<string, string | string[] | undefined>,
  fallbackIp?: string
): string {
  const forwarded = headers['x-forwarded-for'];
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  const firstIp = raw?.split(',')[0]?.trim();
  return firstIp || fallbackIp || 'unknown';
}
