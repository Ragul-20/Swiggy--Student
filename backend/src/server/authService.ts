import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { DemoUser, UserRole } from '../types/swiggy.ts';
import { hashPassword, isMongoConnected, verifyPassword } from './db.ts';
import { RefreshTokenModel, UserModel } from './models.ts';
import { logSecurityEvent } from './security.ts';

const EPHEMERAL_ACCESS_FALLBACK = crypto.randomBytes(32).toString('hex');
const EPHEMERAL_REFRESH_FALLBACK = crypto.randomBytes(32).toString('hex');
export const ACCESS_COOKIE_NAME = 'swiggy_access_token';
export const REFRESH_COOKIE_NAME = 'swiggy_refresh_token';
export const AUTH_COOKIE_NAME = ACCESS_COOKIE_NAME;

export interface JwtPayload {
  sub: string;
  email: string;
  role: UserRole;
  campusId: string;
  sid?: string;
  jti?: string;
  typ?: 'access';
}

export interface AuthenticatedRequest extends Request {
  authUser?: DemoUser;
  authToken?: string;
}

interface LocalRefreshRecord {
  id: string;
  tokenHash: string;
  userId: string;
  familyId: string;
  revokedAt?: Date;
  replacedByHash?: string;
  expiresAt: Date;
  createdAt: Date;
}

const localRefreshStore = new Map<string, LocalRefreshRecord>();
const revokedSessionFamilies = new Set<string>();

function isValidSecretValue(value: string | undefined): value is string {
  return Boolean(
    value &&
      value.length >= 8 &&
      !value.includes('CHANGE_ME') &&
      !value.includes('YOUR_')
  );
}

export function getJwtAccessSecret(): string {
  const access = process.env.JWT_ACCESS_SECRET?.trim();
  if (isValidSecretValue(access)) return access;
  const legacy = process.env.JWT_SECRET?.trim();
  if (isValidSecretValue(legacy)) return legacy;
  return EPHEMERAL_ACCESS_FALLBACK;
}

export function getJwtRefreshSecret(): string {
  const refresh = process.env.JWT_REFRESH_SECRET?.trim();
  if (isValidSecretValue(refresh)) return refresh;
  const legacy = process.env.JWT_SECRET?.trim();
  if (isValidSecretValue(legacy)) return legacy;
  return EPHEMERAL_REFRESH_FALLBACK;
}

export function hasConfiguredJwtSecrets(): { access: boolean; refresh: boolean } {
  const legacy = process.env.JWT_SECRET?.trim();
  return {
    access: isValidSecretValue(process.env.JWT_ACCESS_SECRET?.trim()) || isValidSecretValue(legacy),
    refresh: isValidSecretValue(process.env.JWT_REFRESH_SECRET?.trim()) || isValidSecretValue(legacy),
  };
}

export function hashOpaqueToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function getAccessTtl(): jwt.SignOptions['expiresIn'] {
  return (process.env.ACCESS_TOKEN_TTL?.trim() || '15m') as jwt.SignOptions['expiresIn'];
}

function getRefreshMaxAgeMs(): number {
  const raw = process.env.REFRESH_TOKEN_TTL?.trim() || '7d';
  const match = raw.match(/^(\d+)([smhd])$/i);
  if (!match) return 7 * 24 * 60 * 60 * 1000;
  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return amount * (multipliers[unit] || 24 * 60 * 60 * 1000);
}

export function signAuthToken(user: DemoUser, sessionId?: string): string {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      campusId: user.campusId,
      ...(sessionId ? { sid: sessionId } : {}),
      jti: crypto.randomUUID(),
      typ: 'access',
    } satisfies JwtPayload,
    getJwtAccessSecret(),
    { expiresIn: getAccessTtl() }
  );
}

export function verifyAuthToken(token: string): JwtPayload | null {
  try {
    const decoded = jwt.verify(token, getJwtAccessSecret()) as JwtPayload;
    if (!decoded || !decoded.sub || !decoded.role) return null;
    if (decoded.typ && decoded.typ !== 'access') return null;
    return decoded;
  } catch {
    return null;
  }
}

export function signRecoveryToken(userId: string, email: string): string {
  return jwt.sign({ purpose: 'PASSWORD_RESET', sub: userId, email }, getJwtAccessSecret(), {
    expiresIn: '30m',
  });
}

export function verifyRecoveryToken(token: string): { sub: string; email: string } | null {
  try {
    const decoded = jwt.verify(token, getJwtAccessSecret()) as {
      purpose?: string;
      sub?: string;
      email?: string;
    };
    if (decoded?.purpose !== 'PASSWORD_RESET' || !decoded.sub || !decoded.email) return null;
    return { sub: decoded.sub, email: decoded.email };
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    try {
      const val = decodeURIComponent(part.slice(idx + 1).trim());
      result[key] = val;
    } catch {
      // Ignore malformed cookie values
    }
  }
  return result;
}

export function extractTokenFromRequest(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && /^Bearer\s+/i.test(authHeader)) {
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (token) return token;
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[ACCESS_COOKIE_NAME]) return cookies[ACCESS_COOKIE_NAME];
  return null;
}

export function extractRefreshTokenFromRequest(req: Request): string | null {
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[REFRESH_COOKIE_NAME]) return cookies[REFRESH_COOKIE_NAME];
  const bodyToken =
    typeof (req.body as { refreshToken?: unknown } | undefined)?.refreshToken === 'string'
      ? (req.body as { refreshToken: string }).refreshToken.trim()
      : '';
  return bodyToken || null;
}

function getCookieSecurityFlags(req?: Request) {
  const isProd = process.env.NODE_ENV === 'production';
  const forwardedProto = req?.headers['x-forwarded-proto'];
  const isHttps = Boolean(
    req?.secure ||
      (typeof forwardedProto === 'string' && forwardedProto.toLowerCase().includes('https'))
  );
  const crossSiteCookies =
    (isProd || process.env.COOKIE_SAME_SITE === 'none') && isHttps;
  const domain = process.env.COOKIE_DOMAIN?.trim();
  return {
    httpOnly: true,
    sameSite: (crossSiteCookies ? 'none' : 'lax') as 'none' | 'lax',
    secure: isHttps,
    ...(domain ? { domain } : {}),
  };
}

export function setAuthCookie(res: Response, token: string, req?: Request): void {
  const flags = getCookieSecurityFlags(req);
  res.cookie(ACCESS_COOKIE_NAME, token, {
    ...flags,
    maxAge: 60 * 60 * 1000, // 1 hour cookie lifetime; JWT itself enforces ACCESS_TOKEN_TTL
    path: '/',
  });
}

export function setRefreshCookie(res: Response, refreshToken: string, req?: Request): void {
  const flags = getCookieSecurityFlags(req);
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    ...flags,
    maxAge: getRefreshMaxAgeMs(),
    path: '/api/auth',
  });
}

export function clearAuthCookie(res: Response, req?: Request): void {
  const flags = getCookieSecurityFlags(req);
  res.clearCookie(ACCESS_COOKIE_NAME, { ...flags, path: '/' });
  res.clearCookie(REFRESH_COOKIE_NAME, { ...flags, path: '/api/auth' });
}

async function storeRefreshRecord(record: LocalRefreshRecord): Promise<void> {
  if (isMongoConnected()) {
    await RefreshTokenModel.create({
      _id: record.id,
      id: record.id,
      tokenHash: record.tokenHash,
      userId: record.userId,
      familyId: record.familyId,
      expiresAt: record.expiresAt,
      createdAt: record.createdAt,
    });
    return;
  }
  localRefreshStore.set(record.tokenHash, record);
}

export async function issueSessionTokens(
  res: Response,
  user: DemoUser,
  req?: Request,
  existingFamilyId?: string
): Promise<{ accessToken: string; refreshToken: string; familyId: string }> {
  const familyId = existingFamilyId || `fam-${crypto.randomUUID()}`;
  const accessToken = signAuthToken(user, familyId);
  const rawRefreshToken = jwt.sign(
    {
      sub: user.id,
      familyId,
      jti: crypto.randomUUID(),
      typ: 'refresh',
    },
    getJwtRefreshSecret(),
    { expiresIn: (process.env.REFRESH_TOKEN_TTL?.trim() || '7d') as jwt.SignOptions['expiresIn'] }
  );
  const tokenHash = hashOpaqueToken(rawRefreshToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + getRefreshMaxAgeMs());

  await storeRefreshRecord({
    id: `rt-${crypto.randomUUID()}`,
    tokenHash,
    userId: user.id,
    familyId,
    expiresAt,
    createdAt: now,
  });

  setAuthCookie(res, accessToken, req);
  setRefreshCookie(res, rawRefreshToken, req);
  return { accessToken, refreshToken: rawRefreshToken, familyId };
}

export async function revokeRefreshFamily(familyId: string): Promise<void> {
  if (!familyId) return;
  revokedSessionFamilies.add(familyId);
  const now = new Date();
  if (isMongoConnected()) {
    await RefreshTokenModel.updateMany(
      { familyId, revokedAt: { $exists: false } },
      { $set: { revokedAt: now } }
    );
    return;
  }
  for (const [key, item] of localRefreshStore.entries()) {
    if (item.familyId === familyId && !item.revokedAt) {
      localRefreshStore.set(key, { ...item, revokedAt: now });
    }
  }
}

export async function isSessionFamilyRevoked(familyId: string | undefined): Promise<boolean> {
  if (!familyId) return false;
  if (revokedSessionFamilies.has(familyId)) return true;
  if (isMongoConnected()) {
    const revokedDoc = await RefreshTokenModel.findOne({
      familyId,
      revokedAt: { $exists: true },
      replacedByHash: { $exists: false },
    })
      .select({ _id: 1 })
      .lean();
    if (revokedDoc) {
      revokedSessionFamilies.add(familyId);
      return true;
    }
  } else {
    for (const item of localRefreshStore.values()) {
      if (item.familyId === familyId && item.revokedAt && !item.replacedByHash) {
        revokedSessionFamilies.add(familyId);
        return true;
      }
    }
  }
  return false;
}

export async function revokeAllUserSessions(userId: string): Promise<void> {
  const now = new Date();
  if (isMongoConnected()) {
    const userTokens = await RefreshTokenModel.find({
      userId,
      revokedAt: { $exists: false },
    })
      .select({ familyId: 1 })
      .lean();
    for (const t of userTokens) {
      revokedSessionFamilies.add(t.familyId);
    }
    await RefreshTokenModel.updateMany(
      { userId, revokedAt: { $exists: false } },
      { $set: { revokedAt: now } }
    );
    return;
  }
  for (const [key, item] of localRefreshStore.entries()) {
    if (item.userId === userId && !item.revokedAt) {
      revokedSessionFamilies.add(item.familyId);
      localRefreshStore.set(key, { ...item, revokedAt: now });
    }
  }
}

export async function revokeSessionFromRequest(req: Request, res: Response): Promise<void> {
  const rawRefresh = extractRefreshTokenFromRequest(req);
  if (rawRefresh) {
    const hash = hashOpaqueToken(rawRefresh);
    if (isMongoConnected()) {
      const rec = await RefreshTokenModel.findOne({ tokenHash: hash }).lean();
      if (rec) await revokeRefreshFamily(rec.familyId);
    } else {
      const rec = localRefreshStore.get(hash);
      if (rec) await revokeRefreshFamily(rec.familyId);
    }
  }

  // Also revoke the session family carried in the active access JWT (supports Bearer-only clients)
  const rawAccess = extractTokenFromRequest(req);
  if (rawAccess) {
    const payload = verifyAuthToken(rawAccess);
    if (payload?.sid) {
      await revokeRefreshFamily(payload.sid);
    }
  }

  clearAuthCookie(res, req);
}

export async function rotateRefreshSession(
  req: Request,
  res: Response
): Promise<{ user: DemoUser; accessToken: string; refreshToken: string } | null> {
  const rawRefresh = extractRefreshTokenFromRequest(req);
  if (!rawRefresh) return null;
  try {
    const decoded = jwt.verify(rawRefresh, getJwtRefreshSecret()) as {
      sub?: string;
      typ?: string;
    };
    if (!decoded?.sub || decoded.typ !== 'refresh') {
      clearAuthCookie(res, req);
      return null;
    }
  } catch {
    clearAuthCookie(res, req);
    return null;
  }
  const hash = hashOpaqueToken(rawRefresh);

  let existing: LocalRefreshRecord | null = null;
  if (isMongoConnected()) {
    const doc = await RefreshTokenModel.findOne({ tokenHash: hash }).lean();
    if (doc) existing = doc as unknown as LocalRefreshRecord;
  } else {
    existing = localRefreshStore.get(hash) ?? null;
  }

  if (!existing) {
    clearAuthCookie(res, req);
    return null;
  }

  // Reuse detection: if an already-revoked refresh token is presented, revoke the entire token family!
  if (existing.revokedAt) {
    await revokeRefreshFamily(existing.familyId);
    clearAuthCookie(res, req);
    logSecurityEvent('warn', 'auth.refresh_token_reuse_detected', {
      userId: existing.userId,
      familyId: existing.familyId,
    });
    return null;
  }

  if (new Date(existing.expiresAt).getTime() <= Date.now()) {
    await revokeRefreshFamily(existing.familyId);
    clearAuthCookie(res, req);
    return null;
  }

  const user = await resolveUserById(existing.userId);
  if (!user) {
    await revokeRefreshFamily(existing.familyId);
    clearAuthCookie(res, req);
    return null;
  }

  // Rotate token atomically before issuing replacement
  const nextPair = await issueSessionTokens(res, user, req, existing.familyId);
  const replacementHash = hashOpaqueToken(nextPair.refreshToken);
  const now = new Date();
  if (isMongoConnected()) {
    await RefreshTokenModel.updateOne(
      { tokenHash: hash },
      { $set: { revokedAt: now, replacedByHash: replacementHash } }
    );
  } else {
    localRefreshStore.set(hash, { ...existing, revokedAt: now, replacedByHash: replacementHash });
  }

  return {
    user: sanitizePublicUser(user),
    accessToken: nextPair.accessToken,
    refreshToken: nextPair.refreshToken,
  };
}

export function clearLocalRefreshTokens(): void {
  localRefreshStore.clear();
  revokedSessionFamilies.clear();
}

export function getControlledDemoPassword(role: UserRole): string | null {
  const isProduction = process.env.NODE_ENV === 'production';
  if (role === 'PLATFORM_ADMIN') {
    const adminPass = process.env.DEMO_ADMIN_PASSWORD?.trim();
    if (adminPass) return adminPass;
    if (!isProduction || process.env.ALLOW_DEMO_ECOSYSTEM_API === 'true') {
      return process.env.DEMO_ACCOUNT_PASSWORD?.trim() || 'demo123';
    }
    return null;
  }
  return process.env.DEMO_ACCOUNT_PASSWORD?.trim() || 'demo123';
}

export function isDemoLoginConfigured(): boolean {
  const isProduction = process.env.NODE_ENV === 'production';
  if (!isProduction) return true;
  return (
    process.env.ENABLE_DEMO_LOGIN === 'true' ||
    process.env.ENABLE_DEMO_SWITCHER === 'true' ||
    process.env.ALLOW_DEMO_ECOSYSTEM_API === 'true'
  );
}

export function isPlatformAdminDemoConfigured(): boolean {
  const isProduction = process.env.NODE_ENV === 'production';
  if (!isProduction) return true;
  if (process.env.ALLOW_DEMO_ECOSYSTEM_API === 'true') return true;
  return (
    isDemoLoginConfigured() &&
    process.env.ENABLE_ADMIN_DEMO_LOGIN === 'true' &&
    Boolean(process.env.DEMO_ADMIN_PASSWORD?.trim())
  );
}

export function isDemoServerAllowed(): boolean {
  const isProduction = process.env.NODE_ENV === 'production';
  if (!isProduction) return true;
  if (process.env.ALLOW_DEMO_ECOSYSTEM_API === 'true') return true;
  if (
    !isMongoConnected() &&
    (process.env.ENABLE_DEMO_SWITCHER === 'true' ||
      process.env.VITE_ENABLE_DEMO_SWITCHER === 'true')
  ) {
    return true;
  }
  return false;
}

type LocalUserLookup = {
  getUsers: () => DemoUser[];
  getPasswordHash: (userId: string) => string | undefined;
};
let localLookup: LocalUserLookup | null = null;

export function bindLocalUserLookup(lookup: LocalUserLookup): void {
  localLookup = lookup;
}

export async function resolveUserById(userId: string): Promise<DemoUser | null> {
  if (isMongoConnected()) {
    const doc = await UserModel.findOne({ id: userId }).lean();
    if (!doc) return null;
    const { _id: _unused, passwordHash: _pw, ...rest } = doc as unknown as DemoUser & {
      _id?: string;
      passwordHash?: string;
    };
    return { ...rest, id: doc.id };
  }
  const local = localLookup?.getUsers().find((u) => u.id === userId);
  return local ? structuredClone(local) : null;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractTokenFromRequest(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const payload = verifyAuthToken(token);
  if (!payload || (await isSessionFamilyRevoked(payload.sid))) {
    res.status(401).json({ error: 'Session expired or logged out. Please sign in again.' });
    return;
  }
  const user = await resolveUserById(payload.sub);
  if (!user) {
    res.status(401).json({ error: 'Authenticated account no longer exists.' });
    return;
  }
  req.authUser = user;
  req.authToken = token;
  next();
}

export async function optionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractTokenFromRequest(req);
  if (token) {
    const payload = verifyAuthToken(token);
    if (payload && !(await isSessionFamilyRevoked(payload.sid))) {
      const user = await resolveUserById(payload.sub);
      if (user) {
        req.authUser = user;
        req.authToken = token;
      }
    }
  }
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!roles.includes(req.authUser.role)) {
      res.status(403).json({
        error: `Forbidden: requires role ${roles.join(' or ')}.`,
      });
      return;
    }
    next();
  };
}

export function checkLocalPassword(userId: string, password: string): boolean {
  const stored = localLookup?.getPasswordHash(userId);
  if (stored) return verifyPassword(password, stored);
  return password === 'demo123';
}

export interface PublicSessionSummary {
  id: string;
  sessionTag: string;
  createdAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export function getSessionIdFromRequest(req: Request): string | undefined {
  const token = extractTokenFromRequest(req);
  if (!token) return undefined;
  return verifyAuthToken(token)?.sid;
}

export async function listActiveUserSessions(
  userId: string,
  currentSessionId?: string
): Promise<PublicSessionSummary[]> {
  const now = new Date();
  const byFamily = new Map<string, PublicSessionSummary>();

  if (isMongoConnected()) {
    const docs = await RefreshTokenModel.find({
      userId,
      revokedAt: { $exists: false },
      expiresAt: { $gt: now },
    })
      .sort({ createdAt: -1 })
      .lean();

    for (const d of docs) {
      if (revokedSessionFamilies.has(d.familyId) || byFamily.has(d.familyId)) continue;
      byFamily.set(d.familyId, {
        id: d.id,
        sessionTag: d.familyId.slice(-8).toUpperCase(),
        createdAt: new Date(d.createdAt || now).toISOString(),
        expiresAt: new Date(d.expiresAt).toISOString(),
        isCurrent: Boolean(currentSessionId && d.familyId === currentSessionId),
      });
    }
    return Array.from(byFamily.values());
  }

  for (const item of localRefreshStore.values()) {
    if (
      item.userId !== userId ||
      item.revokedAt ||
      revokedSessionFamilies.has(item.familyId) ||
      item.expiresAt.getTime() <= now.getTime() ||
      byFamily.has(item.familyId)
    ) {
      continue;
    }
    byFamily.set(item.familyId, {
      id: item.id,
      sessionTag: item.familyId.slice(-8).toUpperCase(),
      createdAt: item.createdAt.toISOString(),
      expiresAt: item.expiresAt.toISOString(),
      isCurrent: Boolean(currentSessionId && item.familyId === currentSessionId),
    });
  }
  return Array.from(byFamily.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function sanitizePublicUser(user: DemoUser): DemoUser {
  const baseNotif = user.notificationsEnabled ?? true;
  const prefs = user.notificationPreferences || {
    orderUpdates: baseNotif,
    campusCraveAlerts: baseNotif,
    budgetAlerts: baseNotif,
    communityNotifications: baseNotif,
    promotionalNotifications: false,
  };
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    campusId: user.campusId,
    hostelBlock: user.hostelBlock,
    restaurantId: user.restaurantId,
    dietaryPreference: user.dietaryPreference,
    allergies: Array.isArray(user.allergies) ? user.allergies : [],
    favoriteCuisines: Array.isArray(user.favoriteCuisines) ? user.favoriteCuisines : [],
    dailyBudget: user.dailyBudget ?? 150,
    weeklyBudget: user.weeklyBudget,
    monthlyBudget: user.monthlyBudget,
    studentPassActive: user.studentPassActive,
    rewardPoints: user.rewardPoints,
    verificationStatus: user.verificationStatus,
    emailVerified: user.emailVerified ?? true,
    onboardingComplete: user.onboardingComplete,
    collegeIdNumber: user.collegeIdNumber,
    budgetAlertThreshold: user.budgetAlertThreshold,
    notificationsEnabled: user.notificationsEnabled,
    notificationPreferences: prefs,
    accountDeletionRequestedAt: user.accountDeletionRequestedAt,
    accountDeletionReason: user.accountDeletionReason,
    partnerAutoAcceptOrders: user.partnerAutoAcceptOrders ?? false,
    adminDigestEnabled: user.adminDigestEnabled ?? true,
  };
}

export { hashPassword, verifyPassword };
