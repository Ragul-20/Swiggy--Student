import type express from 'express';

const REDACT_KEYS = new Set([
  'password',
  'newpassword',
  'passwordhash',
  'token',
  'accesstoken',
  'refreshtoken',
  'resettoken',
  'tokenhash',
  'authorization',
  'cookie',
  'secret',
  'jwt_secret',
  'mongodb_uri',
  'gemini_api_key',
]);

export function redactSensitiveFields(value: unknown, depth = 0): unknown {
  if (depth > 6 || value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveFields(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (REDACT_KEYS.has(k.toLowerCase())) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactSensitiveFields(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}

export function logSecurityEvent(
  level: 'info' | 'warn' | 'error',
  event: string,
  meta: Record<string, unknown> = {}
): void {
  const payload = {
    ts: new Date().toISOString(),
    level,
    event,
    ...(redactSensitiveFields(meta) as Record<string, unknown>),
  };
  const line = JSON.stringify(payload);
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else if (process.env.NODE_ENV !== 'test') console.log(line);
}

/**
 * Recursively reject MongoDB operator injection ($gt, $where, $ne, etc.)
 * and prototype pollution keys (__proto__, constructor, prototype).
 */
export function hasUnsafeNoSqlKey(value: unknown, depth = 0): string | null {
  if (depth > 10 || value === null || value === undefined) return null;
  if (Array.isArray(value)) {
    for (const item of value) {
      const hit = hasUnsafeNoSqlKey(item, depth + 1);
      if (hit) return hit;
    }
    return null;
  }
  if (typeof value === 'object') {
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (
        key.startsWith('$') ||
        key.includes('.') ||
        key === '__proto__' ||
        key === 'constructor' ||
        key === 'prototype'
      ) {
        return key;
      }
      const nested = hasUnsafeNoSqlKey(val, depth + 1);
      if (nested) return nested;
    }
  }
  return null;
}

export function rejectNoSqlInjection(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const unsafeBody = hasUnsafeNoSqlKey(req.body);
  const unsafeQuery = hasUnsafeNoSqlKey(req.query);
  const unsafeParams = hasUnsafeNoSqlKey(req.params);
  const badKey = unsafeBody || unsafeQuery || unsafeParams;
  if (badKey) {
    logSecurityEvent('warn', 'nosql_operator_blocked', {
      path: req.path,
      key: badKey,
      ip: req.ip,
    });
    res.status(400).json({
      error: `Invalid input key detected ("${badKey}"). Operator keys are not permitted.`,
    });
    return;
  }
  next();
}

/**
 * Strip dangerous script/control/HTML-injection fragments from plain text fields.
 */
export function sanitizePlainText(input: string, maxLen = 500): string {
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/<\s*script[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi, '')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/javascript\s*:/gi, '')
    .trim()
    .slice(0, maxLen);
}

const PRIVATE_HOST_REGEX =
  /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|0\.0\.0\.0|\[?::1\]?|::ffff:127\.0\.0\.1)$/i;

/**
 * SSRF protection for stored image URLs. Allows bundled /src/assets/ paths,
 * safe base64 image data URIs, or public HTTPS URLs (rejecting internal/metadata hosts).
 */
export function isSafeMediaUrl(rawUrl: string | undefined): boolean {
  if (!rawUrl || !rawUrl.trim()) return true;
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('/src/assets/')) return !trimmed.includes('..');
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed.length <= 3_500_000;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (PRIVATE_HOST_REGEX.test(parsed.hostname)) return false;
    if (parsed.hostname.endsWith('.local') || parsed.hostname.endsWith('.internal')) return false;
    return true;
  } catch {
    return false;
  }
}

export function createCsrfOriginGuard(trustedOrigins: Set<string>) {
  return (req: express.Request, res: express.Response, next: express.NextFunction): void => {
    const method = req.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      next();
      return;
    }

    const fetchSite = (req.headers['sec-fetch-site'] as string | undefined)?.toLowerCase();
    const origin = req.headers.origin;
    const referer = req.headers.referer;

    if (fetchSite === 'cross-site' && (!origin || !trustedOrigins.has(origin))) {
      logSecurityEvent('warn', 'csrf_cross_site_blocked', {
        path: req.path,
        fetchSite,
        origin,
        ip: req.ip,
      });
      res.status(403).json({ error: 'Cross-site state mutation rejected (CSRF guard).' });
      return;
    }

    if (origin && !trustedOrigins.has(origin)) {
      logSecurityEvent('warn', 'csrf_untrusted_origin', { path: req.path, origin, ip: req.ip });
      res.status(403).json({ error: 'Untrusted origin rejected.' });
      return;
    }

    if (!origin && referer) {
      try {
        const refOrigin = new URL(referer).origin;
        if (!trustedOrigins.has(refOrigin)) {
          res.status(403).json({ error: 'Untrusted referer origin rejected.' });
          return;
        }
      } catch {
        res.status(403).json({ error: 'Malformed referer rejected.' });
        return;
      }
    }

    next();
  };
}

