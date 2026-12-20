import crypto from 'crypto';
import type mongoose from 'mongoose';
import { INITIAL_ECOSYSTEM_STATE } from '../data/seedData.ts';
import type {
  AppNotification,
  AuditLogEntry,
  BudgetExpense,
  Campaign,
  Campus,
  CampusCravePricingConfig,
  CommunityComment,
  CommunityPoll,
  CommunityPost,
  Coupon,
  Craving,
  DeliveryBatch,
  DeliverySlot,
  DemoUser,
  EcosystemState,
  FoodDrop,
  FoodReview,
  GroupCartEntry,
  MenuItem,
  Order,
  Restaurant,
  SupportTicket,
  UserRole,
} from '../types/swiggy.ts';
import {
  bindLocalUserLookup,
  checkLocalPassword,
  getControlledDemoPassword,
  hashOpaqueToken,
  hashPassword,
  isDemoLoginConfigured,
  isPlatformAdminDemoConfigured,
  revokeAllUserSessions,
  sanitizePublicUser,
  verifyPassword,
} from './authService.ts';
import {
  buildDefaultSlotsForCampuses,
  connectMongoIfConfigured,
  getLastMongoError,
  isMongoConnected,
  normalizeDishPoolKey,
  runInMongoTransaction,
} from './db.ts';
import {
  AuditLogModel,
  BudgetExpenseModel,
  CampaignModel,
  CampusModel,
  CommunityPollModel,
  CommunityPostModel,
  CouponModel,
  CravingModel,
  DeliveryBatchModel,
  DeliverySlotModel,
  DemandPoolModel,
  EmailVerifyTokenModel,
  FoodDropModel,
  FoodReviewModel,
  IdempotencyRecordModel,
  MenuItemModel,
  NotificationModel,
  OrderModel,
  PasswordResetTokenModel,
  PaymentModel,
  RestaurantModel,
  RewardLedgerModel,
  SupportTicketModel,
  UserModel,
} from './models.ts';
import { broadcastRealtimeEvent } from './realtime.ts';
import { logSecurityEvent } from './security.ts';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// Per-entity async mutexes so concurrent Campus Crave / coupon / budget mutations serialize safely
const entityLocks = new Map<string, Promise<unknown>>();
export async function withEntityLock<T>(key: string, work: () => Promise<T>): Promise<T> {
  const previous = entityLocks.get(key) || Promise.resolve();
  const nextPromise = previous
    .catch(() => undefined)
    .then(() => work());
  const tracked = nextPromise
    .catch(() => undefined)
    .finally(() => {
      if (entityLocks.get(key) === tracked) {
        entityLocks.delete(key);
      }
    });
  entityLocks.set(key, tracked);
  return nextPromise;
}

// Persistent in-memory fallback store used ONLY when MONGODB_URI is not configured
let localStore: EcosystemState = structuredClone(INITIAL_ECOSYSTEM_STATE);
const localPasswordMap = new Map<string, string>();
const localPhoneMap = new Map<string, string>();
const localResetTokens = new Map<string, { id: string; userId: string; email: string; usedAt?: Date; expiresAt: Date }>();
const localVerifyTokens = new Map<string, { id: string; userId: string; email: string; usedAt?: Date; expiresAt: Date }>();
const localIdempotency = new Map<string, { status: number; body: Record<string, unknown>; expiresAt: number }>();
let localAuditLogs: AuditLogEntry[] = [];

function initLocalPasswords(): void {
  localPasswordMap.clear();
  localPhoneMap.clear();
  localResetTokens.clear();
  localVerifyTokens.clear();
  localIdempotency.clear();
  localAuditLogs = [];
  for (const u of localStore.users) {
    const pw = getControlledDemoPassword(u.role) || 'demo123';
    localPasswordMap.set(u.id, hashPassword(pw));
    if (typeof u.dailyBudget !== 'number') u.dailyBudget = 150;
    if (typeof u.emailVerified !== 'boolean') u.emailVerified = true;
  }
  localPhoneMap.set('+919876543210', 'stu-aarav');
  localPhoneMap.set('9876543210', 'stu-aarav');
}
initLocalPasswords();

export async function recordAuditLog(input: {
  actor: DemoUser;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  campusId?: string;
}): Promise<AuditLogEntry> {
  const entry: AuditLogEntry = {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    actorId: input.actor.id,
    actorRole: input.actor.role,
    campusId: input.campusId || input.actor.campusId,
    action: input.action,
    targetType: input.targetType,
    targetId: input.targetId,
    summary: input.summary,
    createdAt: new Date().toISOString(),
  };

  if (isMongoConnected()) {
    await AuditLogModel.create({ ...entry, _id: entry.id });
  } else {
    localAuditLogs.unshift(entry);
    if (localAuditLogs.length > 500) localAuditLogs = localAuditLogs.slice(0, 500);
  }
  logSecurityEvent('info', `audit.${input.action}`, {
    actorId: input.actor.id,
    actorRole: input.actor.role,
    targetType: input.targetType,
    targetId: input.targetId,
  });
  return entry;
}

export async function getAuditLogsForActor(actor: DemoUser): Promise<AuditLogEntry[]> {
  if (actor.role !== 'CAMPUS_ADMIN' && actor.role !== 'PLATFORM_ADMIN') {
    throw new ApiError(403, 'Audit logs are restricted to administrators.');
  }
  if (isMongoConnected()) {
    const query = actor.role === 'PLATFORM_ADMIN' ? {} : { campusId: actor.campusId };
    const docs = await AuditLogModel.find(query).sort({ createdAt: -1 }).limit(100).lean();
    return docs.map((d) => stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as AuditLogEntry);
  }
  return localAuditLogs
    .filter((l) => actor.role === 'PLATFORM_ADMIN' || l.campusId === actor.campusId)
    .slice(0, 100);
}

export async function withIdempotency<T extends Record<string, unknown>>(
  scope: string,
  actorId: string,
  rawKey: string | undefined,
  work: () => Promise<{ status: number; body: T }>
): Promise<{ status: number; body: T; replayed: boolean }> {
  const key = rawKey?.trim();
  if (!key) {
    const fresh = await work();
    return { ...fresh, replayed: false };
  }
  return withEntityLock(`idem:${scope}:${actorId}:${key}`, async () => {
    if (isMongoConnected()) {
      const existing = await IdempotencyRecordModel.findOne({ scope, actorId, key }).lean();
      if (existing && new Date(existing.expiresAt).getTime() > Date.now()) {
        return {
          status: existing.responseStatus,
          body: existing.responseBody as T,
          replayed: true,
        };
      }
      const res = await work();
      if (res.status < 400) {
        await IdempotencyRecordModel.updateOne(
          { scope, actorId, key },
          {
            $setOnInsert: {
              _id: `idem-${crypto.randomUUID()}`,
              id: `idem-${crypto.randomUUID()}`,
              scope,
              actorId,
              key,
              responseStatus: res.status,
              responseBody: res.body,
              expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
              createdAt: new Date(),
            },
          },
          { upsert: true }
        );
      }
      return { ...res, replayed: false };
    }

    const mapKey = `${scope}:${actorId}:${key}`;
    const existing = localIdempotency.get(mapKey);
    if (existing && existing.expiresAt > Date.now()) {
      return { status: existing.status, body: existing.body as T, replayed: true };
    }
    const res = await work();
    if (res.status < 400) {
      localIdempotency.set(mapKey, {
        status: res.status,
        body: res.body,
        expiresAt: Date.now() + 24 * 60 * 60 * 1000,
      });
    }
    return { ...res, replayed: false };
  });
}

bindLocalUserLookup({
  getUsers: () => localStore.users,
  getPasswordHash: (userId: string) => localPasswordMap.get(userId),
});

export function refreshLocalDemoPasswords(): void {
  initLocalPasswords();
}

export function getLocalStoreSnapshot(): EcosystemState {
  return localStore;
}

export function resetLocalStore(): EcosystemState {
  localStore = structuredClone(INITIAL_ECOSYSTEM_STATE);
  initLocalPasswords();
  broadcastRealtimeEvent('ecosystem:update', { reason: 'reset' });
  return localStore;
}

export function replaceLocalStore(next: EcosystemState): void {
  localStore = next;
  for (const u of next.users) {
    if (!localPasswordMap.has(u.id)) {
      localPasswordMap.set(u.id, hashPassword('demo123'));
    }
  }
  broadcastRealtimeEvent('ecosystem:update', { reason: 'sync' });
}

export const SEEDED_DEMO_ORDER = INITIAL_ECOSYSTEM_STATE.users.map((u) => u.id);
export const SEEDED_DEMO_USER_IDS = new Set(SEEDED_DEMO_ORDER);
const SEEDED_MENU_ORDER = new Map(INITIAL_ECOSYSTEM_STATE.menuItems.map((m, i) => [m.id, i]));

function sortMenuItemsConsistently(items: MenuItem[]): MenuItem[] {
  return [...items].sort((a, b) => {
    const aSeedIdx = SEEDED_MENU_ORDER.get(a.id);
    const bSeedIdx = SEEDED_MENU_ORDER.get(b.id);
    if (aSeedIdx === undefined && bSeedIdx === undefined) {
      return b.id.localeCompare(a.id);
    }
    if (aSeedIdx === undefined) return -1;
    if (bSeedIdx === undefined) return 1;
    return aSeedIdx - bSeedIdx;
  });
}

export async function getDemoAccountsList(): Promise<DemoUser[]> {
  const allowDemo = isDemoLoginConfigured();
  if (!allowDemo) return [];
  const allowAdminDemo = isPlatformAdminDemoConfigured();

  let rawUsers: DemoUser[];
  if (isMongoConnected()) {
    const docs = await UserModel.find({
      id: { $in: SEEDED_DEMO_ORDER },
    }).lean();
    rawUsers = docs.map((d) =>
      stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as DemoUser
    );
  } else {
    rawUsers = localStore.users.filter((u) => SEEDED_DEMO_USER_IDS.has(u.id));
  }

  const orderIndex = new Map(SEEDED_DEMO_ORDER.map((id, i) => [id, i]));
  return rawUsers
    .filter((u) => {
      if (u.role === 'PLATFORM_ADMIN' && !allowAdminDemo) return false;
      return Boolean(getControlledDemoPassword(u.role));
    })
    .sort((a, b) => (orderIndex.get(a.id) ?? 99) - (orderIndex.get(b.id) ?? 99))
    .map((u) => {
      const clean = sanitizePublicUser(u);
      const demoPassword = getControlledDemoPassword(clean.role);
      return demoPassword ? { ...clean, demoPassword } : clean;
    });
}

function stripMongoDoc<T extends Record<string, unknown>>(doc: T): Omit<T, '_id'> {
  const copy = { ...doc };
  if ('_id' in copy) {
    delete copy._id;
  }
  if ('passwordHash' in copy) {
    delete copy.passwordHash;
  }
  return copy;
}

export async function addNotificationRecord(
  input: Omit<AppNotification, 'id' | 'createdAt' | 'read'> & { id?: string }
): Promise<AppNotification> {
  const item: AppNotification = {
    id: input.id || `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    userId: input.userId,
    campusId: input.campusId,
    title: input.title,
    message: input.message,
    read: false,
    createdAt: new Date().toISOString(),
  };

  if (isMongoConnected()) {
    await NotificationModel.create({ ...item, _id: item.id });
  } else {
    localStore.notifications.unshift(item);
  }
  broadcastRealtimeEvent('notification:new', {
    campusId: item.campusId,
    userId: item.userId,
    notification: item,
  });
  return item;
}

// ---------- AUTH & PROFILE ----------

export async function registerUserAccount(input: {
  name: string;
  email: string;
  password: string;
  campusId?: string;
  role?: string;
  collegeIdNumber?: string;
  restaurantDetails?: {
    restaurantName?: string;
    cuisines?: string;
    isPureVeg?: boolean;
    priceForTwo?: number;
    tagline?: string;
    operatingHours?: string;
    servedCampusIds?: string[];
  };
}): Promise<DemoUser> {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (name.length < 2) throw new ApiError(400, 'Please enter your full name (at least 2 characters).');
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ApiError(400, 'Please enter a valid email address.');
  }
  if (!input.password || input.password.length < 6) {
    throw new ApiError(400, 'Password must be at least 6 characters.');
  }

  // Strictly require an active MongoDB Atlas connection for account registration (no in-memory fallback)
  if (!isMongoConnected()) {
    await connectMongoIfConfigured();
  }
  if (!isMongoConnected()) {
    const reason = getLastMongoError();
    const isWhitelistIssue = Boolean(reason && /whitelist|serverSelectionTimeout|ENOTFOUND|ECONNREFUSED/i.test(reason));
    throw new ApiError(
      503,
      isWhitelistIssue
        ? 'Database connection unavailable: MongoDB Atlas rejected this server IP. Whitelist your IP in MongoDB Atlas Network Access and try again.'
        : 'Database connection unavailable: MongoDB Atlas must be connected to create new accounts.'
    );
  }

  // Strictly forbid self-registration as CAMPUS_ADMIN or PLATFORM_ADMIN
  const safeRole: UserRole =
    input.role === 'RESTAURANT_PARTNER' ? 'RESTAURANT_PARTNER' : 'STUDENT';
  const campusId = input.campusId?.trim() || 'iit-madras';
  const passwordHash = hashPassword(input.password);
  const id = `usr-${crypto.randomUUID()}`;

  const rawRestName =
    safeRole === 'RESTAURANT_PARTNER'
      ? input.restaurantDetails?.restaurantName?.trim()
      : undefined;
  const restaurantId =
    rawRestName && rawRestName.length >= 2
      ? `rest-${crypto.randomUUID().slice(0, 8)}`
      : undefined;

  const newUser: DemoUser = {
    id,
    name,
    email,
    role: safeRole,
    campusId,
    restaurantId,
    dietaryPreference: 'ALL',
    dailyBudget: 150,
    weeklyBudget: 700,
    monthlyBudget: 2800,
    studentPassActive: safeRole === 'STUDENT',
    rewardPoints: safeRole === 'STUDENT' ? 120 : 0,
    verificationStatus: safeRole === 'STUDENT' && input.collegeIdNumber ? 'SIMULATED_VERIFIED' : 'PENDING',
    emailVerified: safeRole === 'STUDENT' && Boolean(input.collegeIdNumber),
    onboardingComplete: Boolean(restaurantId),
    collegeIdNumber: input.collegeIdNumber?.trim() || undefined,
    budgetAlertThreshold: 80,
    notificationsEnabled: true,
  };

  const existing = await UserModel.findOne({ email }).lean();
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists. Please sign in.');
  }

  try {
    await UserModel.create({ ...newUser, _id: newUser.id, passwordHash });
  } catch (err: unknown) {
    const mongoErr = err as { code?: number } | undefined;
    if (mongoErr?.code === 11000) {
      throw new ApiError(409, 'An account with this email already exists. Please sign in.');
    }
    throw err;
  }

  if (restaurantId && rawRestName) {
    const details = input.restaurantDetails || {};
    const parsedCuisines = (details.cuisines || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const mergedServedCampuses = Array.from(
      new Set([campusId, ...(details.servedCampusIds || []).map((c) => c.trim()).filter(Boolean)])
    );
    const restaurantDoc: Restaurant = {
      id: restaurantId,
      name: rawRestName,
      campusId,
      servedCampusIds: mergedServedCampuses,
      cuisines: parsedCuisines.length > 0 ? parsedCuisines : ['South Indian', 'Meals'],
      rating: 4.3,
      reviewCount: 1,
      deliveryEstimate: '20–28 mins (Demo)',
      pickupEstimate: '10 mins pickup',
      isPureVeg: Boolean(details.isPureVeg),
      priceForTwo: details.priceForTwo ?? 180,
      studentOfferBadge: 'Campus Launch Offer',
      approved: false,
      imageUrl: '/src/assets/images/card_food_discovery_1796737861691.jpg',
      tagline: details.tagline?.trim() || 'Fresh campus kitchen meals delivered fast.',
      operatingHours: details.operatingHours?.trim() || '9:00 AM – 11:00 PM',
    };
    await RestaurantModel.create({
      ...restaurantDoc,
      _id: restaurantId,
      ownerUserId: newUser.id,
    });
    broadcastRealtimeEvent('ecosystem:update', { campusId });
  }

  if (newUser.rewardPoints > 0) {
    const rewId = `rew-${crypto.randomUUID()}`;
    await RewardLedgerModel.create({
      _id: rewId,
      id: rewId,
      userId: newUser.id,
      delta: newUser.rewardPoints,
      type: 'EARNED',
      reason: 'Welcome Student Pass bonus',
      createdAt: new Date().toISOString(),
    });
  }

  await addNotificationRecord({
    userId: newUser.id,
    campusId,
    title: 'Welcome to Swiggy Student!',
    message:
      safeRole === 'RESTAURANT_PARTNER'
        ? 'Complete kitchen onboarding to publish Student Deals and Food Drops.'
        : 'Complete campus preferences to unlock Student Pass discounts and Campus Crave.',
  });

  return sanitizePublicUser(newUser);
}

export async function loginUserWithEmail(email: string, password: string): Promise<DemoUser> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !password) {
    throw new ApiError(400, 'Please enter both email and password.');
  }

  if (isMongoConnected()) {
    const doc = await UserModel.findOne({ email: normalizedEmail }).select('+passwordHash').lean();
    if (!doc) {
      throw new ApiError(401, 'Invalid email or password.');
    }
    if (!verifyPassword(password, String(doc.passwordHash || ''))) {
      throw new ApiError(401, 'Incorrect password. Please try again or reset your password.');
    }
    return sanitizePublicUser(stripMongoDoc(doc as unknown as Record<string, unknown>) as unknown as DemoUser);
  }

  const found = localStore.users.find((u) => u.email.toLowerCase() === normalizedEmail);
  if (!found) {
    throw new ApiError(401, 'No account matches this email. Create an account or use Quick Demo Login.');
  }
  const storedHash = localPasswordMap.get(found.id);
  const valid = storedHash ? verifyPassword(password, storedHash) : password === 'demo123';
  if (!valid) {
    throw new ApiError(401, 'Incorrect password. Demo accounts use password "demo123".');
  }
  return sanitizePublicUser(found);
}

export async function findOrCreatePhoneUser(phone: string, campusId?: string): Promise<DemoUser> {
  const cleanDigits = phone.replace(/\D/g, '').slice(-10);
  if (cleanDigits.length !== 10) {
    throw new ApiError(400, 'Please enter a valid 10-digit Indian mobile number.');
  }
  const normalizedPhone = `+91${cleanDigits}`;

  if (isMongoConnected()) {
    let doc = await UserModel.findOne({ phone: normalizedPhone }).lean();
    if (!doc) {
      const id = `stu-otp-${cleanDigits}`;
      const created: DemoUser = {
        id,
        name: `Student ${cleanDigits.slice(-4)}`,
        email: `student.${cleanDigits}@campus.swiggy.in`,
        role: 'STUDENT',
        campusId: campusId || 'iit-madras',
        dietaryPreference: 'ALL',
        weeklyBudget: 700,
        monthlyBudget: 2800,
        studentPassActive: true,
        rewardPoints: 100,
        verificationStatus: 'PENDING',
        onboardingComplete: false,
        budgetAlertThreshold: 80,
        notificationsEnabled: true,
      };
      await UserModel.create({
        ...created,
        _id: created.id,
        phone: normalizedPhone,
        passwordHash: hashPassword(Math.random().toString(36).slice(2) + cleanDigits),
      });
      return sanitizePublicUser(created);
    }
    return sanitizePublicUser(stripMongoDoc(doc as unknown as Record<string, unknown>) as unknown as DemoUser);
  }

  const mappedId = localPhoneMap.get(normalizedPhone) || localPhoneMap.get(cleanDigits);
  let found = mappedId ? localStore.users.find((u) => u.id === mappedId) : undefined;
  if (!found) {
    found = {
      id: `stu-otp-${cleanDigits}`,
      name: `Student ${cleanDigits.slice(-4)}`,
      email: `student.${cleanDigits}@campus.swiggy.in`,
      role: 'STUDENT',
      campusId: campusId || 'iit-madras',
      dietaryPreference: 'ALL',
      weeklyBudget: 700,
      monthlyBudget: 2800,
      studentPassActive: true,
      rewardPoints: 100,
      verificationStatus: 'PENDING',
      onboardingComplete: false,
      budgetAlertThreshold: 80,
      notificationsEnabled: true,
    };
    localStore.users.push(found);
    localPasswordMap.set(found.id, hashPassword(cleanDigits));
    localPhoneMap.set(normalizedPhone, found.id);
    localPhoneMap.set(cleanDigits, found.id);
  }
  return sanitizePublicUser(found);
}

export async function findUserByEmail(email: string): Promise<DemoUser | null> {
  const normalized = email.trim().toLowerCase();
  if (isMongoConnected()) {
    const doc = await UserModel.findOne({ email: normalized }).lean();
    return doc
      ? sanitizePublicUser(stripMongoDoc(doc as unknown as Record<string, unknown>) as unknown as DemoUser)
      : null;
  }
  const found = localStore.users.find((u) => u.email.toLowerCase() === normalized);
  return found ? sanitizePublicUser(found) : null;
}

export async function updateUserPassword(userId: string, newPassword: string): Promise<void> {
  if (!newPassword || newPassword.length < 6) {
    throw new ApiError(400, 'New password must be at least 6 characters.');
  }
  const passwordHash = hashPassword(newPassword);
  if (isMongoConnected()) {
    await UserModel.updateOne({ id: userId }, { $set: { passwordHash } });
  } else {
    localPasswordMap.set(userId, passwordHash);
  }
  await revokeAllUserSessions(userId);
}

export async function changeOwnPasswordAction(
  userId: string,
  currentPassword: string,
  newPassword: string
): Promise<DemoUser> {
  if (!currentPassword || !newPassword) {
    throw new ApiError(400, 'Current password and new password are required.');
  }
  if (newPassword.length < 6) {
    throw new ApiError(400, 'New password must be at least 6 characters.');
  }
  if (currentPassword === newPassword) {
    throw new ApiError(400, 'New password must be different from your current password.');
  }

  let userOut: DemoUser;
  if (isMongoConnected()) {
    const doc = await UserModel.findOne({ id: userId }).select('+passwordHash').lean();
    if (!doc) throw new ApiError(404, 'Account not found.');
    if (!verifyPassword(currentPassword, String(doc.passwordHash || ''))) {
      throw new ApiError(401, 'Current password is incorrect.');
    }
    userOut = sanitizePublicUser(
      stripMongoDoc(doc as unknown as Record<string, unknown>) as unknown as DemoUser
    );
  } else {
    const found = localStore.users.find((u) => u.id === userId);
    if (!found) throw new ApiError(404, 'Account not found.');
    const storedHash = localPasswordMap.get(found.id);
    const valid = storedHash ? verifyPassword(currentPassword, storedHash) : currentPassword === 'demo123';
    if (!valid) {
      throw new ApiError(401, 'Current password is incorrect.');
    }
    userOut = sanitizePublicUser(found);
  }

  await updateUserPassword(userId, newPassword);
  return userOut;
}

export async function createPasswordResetTokenAction(email: string): Promise<{ token: string; user: DemoUser } | null> {
  const normalized = email.trim().toLowerCase();
  const user = await findUserByEmail(normalized);
  if (!user) return null;

  const rawToken = `${crypto.randomUUID()}.${crypto.randomBytes(16).toString('hex')}`;
  const tokenHash = hashOpaqueToken(rawToken);
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
  const recordId = `prt-${crypto.randomUUID()}`;

  if (isMongoConnected()) {
    await PasswordResetTokenModel.create({
      _id: recordId,
      id: recordId,
      tokenHash,
      userId: user.id,
      email: normalized,
      expiresAt,
      createdAt: new Date(),
    });
  } else {
    localResetTokens.set(tokenHash, {
      id: recordId,
      userId: user.id,
      email: normalized,
      expiresAt,
    });
  }
  return { token: rawToken, user };
}

export async function consumePasswordResetTokenAction(rawToken: string, newPassword: string): Promise<void> {
  const tokenHash = hashOpaqueToken(rawToken);
  const now = new Date();
  if (isMongoConnected()) {
    const consumed = await PasswordResetTokenModel.findOneAndUpdate(
      { tokenHash, usedAt: { $exists: false }, expiresAt: { $gt: now } },
      { $set: { usedAt: now } },
      { new: true }
    ).lean();
    if (!consumed) {
      throw new ApiError(400, 'Recovery link expired, already used, or invalid.');
    }
    await updateUserPassword(consumed.userId, newPassword);
    return;
  }

  const localRec = localResetTokens.get(tokenHash);
  if (!localRec || localRec.usedAt || localRec.expiresAt.getTime() <= Date.now()) {
    throw new ApiError(400, 'Recovery link expired, already used, or invalid.');
  }
  localRec.usedAt = now;
  await updateUserPassword(localRec.userId, newPassword);
}

export async function requestEmailVerificationAction(userId: string): Promise<{ token: string; email: string }> {
  let email = '';
  if (isMongoConnected()) {
    const u = await UserModel.findOne({ id: userId }).lean();
    if (!u) throw new ApiError(404, 'User not found.');
    email = u.email;
  } else {
    const u = localStore.users.find((x) => x.id === userId);
    if (!u) throw new ApiError(404, 'User not found.');
    email = u.email;
  }

  const rawToken = `${crypto.randomUUID()}.${crypto.randomBytes(16).toString('hex')}`;
  const tokenHash = hashOpaqueToken(rawToken);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const recordId = `evt-${crypto.randomUUID()}`;

  if (isMongoConnected()) {
    await EmailVerifyTokenModel.create({
      _id: recordId,
      id: recordId,
      tokenHash,
      userId,
      email: email.toLowerCase(),
      expiresAt,
      createdAt: new Date(),
    });
  } else {
    localVerifyTokens.set(tokenHash, {
      id: recordId,
      userId,
      email: email.toLowerCase(),
      expiresAt,
    });
  }

  return { token: rawToken, email };
}

export async function verifyEmailWithTokenAction(rawToken: string): Promise<DemoUser> {
  const tokenHash = hashOpaqueToken(rawToken);
  const now = new Date();
  if (isMongoConnected()) {
    const consumed = await EmailVerifyTokenModel.findOneAndUpdate(
      { tokenHash, usedAt: { $exists: false }, expiresAt: { $gt: now } },
      { $set: { usedAt: now } },
      { new: true }
    ).lean();
    if (!consumed) {
      throw new ApiError(400, 'Verification token is invalid, expired, or already used.');
    }
    const updated = await UserModel.findOneAndUpdate(
      { id: consumed.userId },
      { $set: { emailVerified: true } },
      { new: true }
    ).lean();
    if (!updated) throw new ApiError(404, 'User account not found.');
    return sanitizePublicUser(
      stripMongoDoc(updated as unknown as Record<string, unknown>) as unknown as DemoUser
    );
  }

  const localRec = localVerifyTokens.get(tokenHash);
  if (!localRec || localRec.usedAt || localRec.expiresAt.getTime() <= Date.now()) {
    throw new ApiError(400, 'Verification token is invalid, expired, or already used.');
  }
  localRec.usedAt = now;
  const u = localStore.users.find((x) => x.id === localRec.userId);
  if (!u) throw new ApiError(404, 'User account not found.');
  u.emailVerified = true;
  return sanitizePublicUser(u);
}

export async function createUserByAdminAction(
  actor: DemoUser,
  input: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    campusId: string;
    restaurantId?: string;
  }
): Promise<DemoUser> {
  if (actor.role !== 'PLATFORM_ADMIN') {
    throw new ApiError(403, 'Only Platform Admins can provision privileged or managed accounts.');
  }
  const email = input.email.trim().toLowerCase();
  const passwordHash = hashPassword(input.password);
  const id = `usr-adm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;

  const created: DemoUser = {
    id,
    name: input.name.trim(),
    email,
    role: input.role,
    campusId: input.campusId.trim(),
    restaurantId: input.restaurantId?.trim() || undefined,
    dietaryPreference: 'ALL',
    dailyBudget: 150,
    weeklyBudget: 700,
    monthlyBudget: 2800,
    studentPassActive: input.role === 'STUDENT',
    rewardPoints: input.role === 'STUDENT' ? 100 : 0,
    verificationStatus: 'SIMULATED_VERIFIED',
    emailVerified: true,
    onboardingComplete: true,
    budgetAlertThreshold: 80,
    notificationsEnabled: true,
  };

  if (isMongoConnected()) {
    const existing = await UserModel.findOne({ email }).lean();
    if (existing) throw new ApiError(409, 'An account with this email already exists.');
    await UserModel.create({ ...created, _id: created.id, passwordHash });
  } else {
    if (localStore.users.some((u) => u.email.toLowerCase() === email)) {
      throw new ApiError(409, 'An account with this email already exists.');
    }
    localStore.users.push(created);
    localPasswordMap.set(created.id, passwordHash);
  }

  await recordAuditLog({
    actor,
    action: 'USER_PROVISIONED',
    targetType: 'USER',
    targetId: created.id,
    campusId: created.campusId,
    summary: `Provisioned ${created.role} account for ${created.email}`,
  });

  broadcastRealtimeEvent('ecosystem:update', { reason: 'user_provisioned' });
  return sanitizePublicUser(created);
}

export async function updateOwnProfile(
  userId: string,
  patch: Partial<DemoUser>
): Promise<DemoUser> {
  // Explicit allowlist: NEVER permit role, rewardPoints, verificationStatus, or restaurantId escalation
  const safePatch: Partial<DemoUser> = {};
  if (typeof patch.name === 'string' && patch.name.trim()) safePatch.name = patch.name.trim();
  if (typeof patch.campusId === 'string' && patch.campusId.trim()) safePatch.campusId = patch.campusId.trim();
  if (typeof patch.hostelBlock === 'string') safePatch.hostelBlock = patch.hostelBlock.trim();
  if (
    patch.dietaryPreference === 'ALL' ||
    patch.dietaryPreference === 'VEG' ||
    patch.dietaryPreference === 'NON_VEG'
  ) {
    safePatch.dietaryPreference = patch.dietaryPreference;
  }
  if (Array.isArray(patch.allergies)) {
    safePatch.allergies = Array.from(
      new Set(patch.allergies.map((a) => String(a).trim()).filter(Boolean))
    ).slice(0, 15);
  }
  if (Array.isArray(patch.favoriteCuisines)) {
    safePatch.favoriteCuisines = Array.from(
      new Set(patch.favoriteCuisines.map((c) => String(c).trim()).filter(Boolean))
    ).slice(0, 15);
  }
  if (typeof patch.dailyBudget === 'number' && patch.dailyBudget >= 50) {
    safePatch.dailyBudget = Math.round(patch.dailyBudget);
  }
  if (typeof patch.weeklyBudget === 'number' && patch.weeklyBudget >= 100) {
    safePatch.weeklyBudget = Math.round(patch.weeklyBudget);
  }
  if (typeof patch.monthlyBudget === 'number' && patch.monthlyBudget >= 400) {
    safePatch.monthlyBudget = Math.round(patch.monthlyBudget);
  }
  if (typeof patch.budgetAlertThreshold === 'number') {
    safePatch.budgetAlertThreshold = Math.min(100, Math.max(10, Math.round(patch.budgetAlertThreshold)));
  }
  if (patch.notificationPreferences && typeof patch.notificationPreferences === 'object') {
    const np = patch.notificationPreferences;
    safePatch.notificationPreferences = {
      orderUpdates: Boolean(np.orderUpdates),
      campusCraveAlerts: Boolean(np.campusCraveAlerts),
      budgetAlerts: Boolean(np.budgetAlerts),
      communityNotifications: Boolean(np.communityNotifications),
      promotionalNotifications: Boolean(np.promotionalNotifications),
    };
    safePatch.notificationsEnabled = Object.values(safePatch.notificationPreferences).some(Boolean);
  } else if (typeof patch.notificationsEnabled === 'boolean') {
    safePatch.notificationsEnabled = patch.notificationsEnabled;
  }
  if (typeof patch.collegeIdNumber === 'string' && patch.collegeIdNumber.trim()) {
    safePatch.collegeIdNumber = patch.collegeIdNumber.trim();
  }
  if (typeof patch.onboardingComplete === 'boolean') {
    safePatch.onboardingComplete = patch.onboardingComplete;
  }
  if (typeof patch.studentPassActive === 'boolean') {
    safePatch.studentPassActive = patch.studentPassActive;
  }
  if (typeof patch.partnerAutoAcceptOrders === 'boolean') {
    safePatch.partnerAutoAcceptOrders = patch.partnerAutoAcceptOrders;
  }
  if (typeof patch.adminDigestEnabled === 'boolean') {
    safePatch.adminDigestEnabled = patch.adminDigestEnabled;
  }

  if (isMongoConnected()) {
    const updated = await UserModel.findOneAndUpdate(
      { id: userId },
      { $set: safePatch },
      { new: true }
    ).lean();
    if (!updated) throw new ApiError(404, 'User account not found.');
    return sanitizePublicUser(
      stripMongoDoc(updated as unknown as Record<string, unknown>) as unknown as DemoUser
    );
  }

  const idx = localStore.users.findIndex((u) => u.id === userId);
  if (idx < 0) throw new ApiError(404, 'User account not found.');
  localStore.users[idx] = { ...localStore.users[idx], ...safePatch };
  return sanitizePublicUser(localStore.users[idx]);
}

export async function requestAccountDeletionAction(
  user: DemoUser,
  reason?: string
): Promise<DemoUser> {
  const requestedAt = new Date().toISOString();
  const cleanReason = reason?.trim() || 'Requested from Account Settings';

  let updatedUser: DemoUser;
  if (isMongoConnected()) {
    const updated = await UserModel.findOneAndUpdate(
      { id: user.id },
      {
        $set: {
          accountDeletionRequestedAt: requestedAt,
          accountDeletionReason: cleanReason,
        },
      },
      { new: true }
    ).lean();
    if (!updated) throw new ApiError(404, 'User account not found.');
    updatedUser = sanitizePublicUser(
      stripMongoDoc(updated as unknown as Record<string, unknown>) as unknown as DemoUser
    );
  } else {
    const idx = localStore.users.findIndex((u) => u.id === user.id);
    if (idx < 0) throw new ApiError(404, 'User account not found.');
    localStore.users[idx] = {
      ...localStore.users[idx],
      accountDeletionRequestedAt: requestedAt,
      accountDeletionReason: cleanReason,
    };
    updatedUser = sanitizePublicUser(localStore.users[idx]);
  }

  await createSupportTicketAction(user, {
    category: 'OTHER',
    subject: `Account Deletion Request (${user.email})`,
    message: cleanReason,
  });

  await recordAuditLog({
    actor: user,
    action: 'ACCOUNT_DELETION_REQUESTED',
    targetType: 'USER',
    targetId: user.id,
    campusId: user.campusId,
    summary: `Account deletion requested by ${user.email}: ${cleanReason}`,
  });

  return updatedUser;
}

// ---------- CAMPUS CRAVE SLOTS, SMART BATCH AGGREGATION & PRICING ----------

export const MAX_DELIVERY_BATCH_SIZE = 10;

export function getCampusCraveDeliveryPricing(): CampusCravePricingConfig {
  const rawRegular = process.env.CAMPUS_CRAVE_REGULAR_DELIVERY_FEE;
  const rawCrave = process.env.CAMPUS_CRAVE_DELIVERY_FEE;
  const regularDeliveryFee =
    rawRegular !== undefined && Number.isFinite(Number(rawRegular))
      ? Math.max(0, Math.round(Number(rawRegular)))
      : 40;
  const campusCraveDeliveryFee =
    rawCrave !== undefined && Number.isFinite(Number(rawCrave))
      ? Math.max(0, Math.round(Number(rawCrave)))
      : 10;
  const potentialSavings = Math.max(0, regularDeliveryFee - campusCraveDeliveryFee);
  return {
    regularDeliveryFee,
    campusCraveDeliveryFee,
    potentialSavings,
    maxBatchSize: MAX_DELIVERY_BATCH_SIZE,
    isPrototypePricing: true,
  };
}

export function computeSplitDeliveryFee(baseFee: number, participantCount: number): number {
  const safeBase = Math.max(0, Math.round(baseFee));
  if (safeBase === 0) return 0;
  const count = Math.max(1, Math.round(participantCount));
  return Math.max(1, Math.round(safeBase / count));
}

function enrichBatchesWithSplitMeta(
  batches: DeliveryBatch[],
  orders: Pick<Order, 'batchId' | 'userId' | 'status'>[],
  actorId?: string
): DeliveryBatch[] {
  const baseFee = getCampusCraveDeliveryPricing().regularDeliveryFee;
  const usersByBatch = new Map<string, Set<string>>();
  for (const ord of orders) {
    if (!ord.batchId || ord.status === 'CANCELLED') continue;
    let set = usersByBatch.get(ord.batchId);
    if (!set) {
      set = new Set<string>();
      usersByBatch.set(ord.batchId, set);
    }
    set.add(ord.userId);
  }
  return batches.map((batch) => {
    const userSet = usersByBatch.get(batch.id);
    const participantCount = userSet ? userSet.size : batch.orderCount > 0 ? 1 : 0;
    const currentSplitFee = computeSplitDeliveryFee(baseFee, Math.max(1, participantCount));
    return {
      ...batch,
      orderIds: actorId ? batch.orderIds : [],
      participantCount,
      currentSplitFee,
      includesCurrentUser: actorId && userSet ? userSet.has(actorId) : false,
    };
  });
}

interface PendingSplitNotification {
  userId: string;
  campusId: string;
  title: string;
  message: string;
}

async function rebalanceBatchDeliveryFees(params: {
  batchId: string;
  campusId: string;
  slotLabel: string;
  baseFee: number;
  newlyJoinedUserId?: string;
  session?: mongoose.ClientSession | null;
}): Promise<{
  splitCount: number;
  splitFee: number;
  savings: number;
  updatedOrdersById: Map<string, Order>;
  notifications: PendingSplitNotification[];
}> {
  const { batchId, campusId, slotLabel, baseFee, newlyJoinedUserId, session } = params;
  const notifications: PendingSplitNotification[] = [];
  const updatedOrdersById = new Map<string, Order>();

  const activeOrders: Order[] = isMongoConnected()
    ? ((await OrderModel.find({ batchId, status: { $ne: 'CANCELLED' } })
        .sort({ createdAt: 1, id: 1 })
        .session(session || null)
        .lean()) as unknown as Order[]).map(
        (d) => stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as Order
      )
    : localStore.orders
        .filter((o) => o.batchId === batchId && o.status !== 'CANCELLED')
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));

  if (activeOrders.length === 0) {
    return {
      splitCount: 1,
      splitFee: baseFee,
      savings: 0,
      updatedOrdersById,
      notifications,
    };
  }

  const splitCount = Math.max(1, new Set(activeOrders.map((o) => o.userId)).size);
  const splitFee = computeSplitDeliveryFee(baseFee, splitCount);
  const savings = Math.max(0, baseFee - splitFee);
  const seenUsers = new Set<string>();

  for (const ord of activeOrders) {
    const isFeeBearingForUser = !seenUsers.has(ord.userId);
    seenUsers.add(ord.userId);
    const prevFee = typeof ord.deliveryFee === 'number' ? ord.deliveryFee : baseFee;
    const targetFee = isFeeBearingForUser ? splitFee : 0;
    const targetSavings = isFeeBearingForUser ? savings : 0;
    const netFoodSubtotal = Math.max(0, (ord.subtotal || 0) - (ord.discount || 0));
    const targetTotal = netFoodSubtotal + targetFee;

    const changed =
      ord.regularDeliveryFee !== baseFee ||
      ord.deliveryFee !== targetFee ||
      ord.deliverySavings !== targetSavings ||
      ord.deliverySplitCount !== splitCount ||
      ord.totalAmount !== targetTotal;

    if (changed) {
      if (isMongoConnected()) {
        await OrderModel.updateOne(
          { id: ord.id },
          {
            $set: {
              regularDeliveryFee: baseFee,
              deliveryFee: targetFee,
              deliverySavings: targetSavings,
              deliverySplitCount: splitCount,
              totalAmount: targetTotal,
            },
          },
          { session: session || undefined }
        );
        if (ord.linkedDropId) {
          await PaymentModel.updateOne(
            { referenceId: ord.linkedDropId, userId: ord.userId },
            { $set: { amount: targetTotal } },
            { session: session || undefined }
          );
          await FoodDropModel.updateOne(
            { id: ord.linkedDropId, 'confirmations.userId': ord.userId },
            { $set: { 'confirmations.$.totalAmount': targetTotal } },
            { session: session || undefined }
          );
        } else {
          await PaymentModel.updateOne(
            { referenceId: ord.id },
            { $set: { amount: targetTotal } },
            { session: session || undefined }
          );
        }
      } else {
        ord.regularDeliveryFee = baseFee;
        ord.deliveryFee = targetFee;
        ord.deliverySavings = targetSavings;
        ord.deliverySplitCount = splitCount;
        ord.totalAmount = targetTotal;
        if (ord.linkedDropId) {
          const drop = localStore.foodDrops.find((d) => d.id === ord.linkedDropId);
          const conf = drop?.confirmations.find((c) => c.userId === ord.userId);
          if (conf) conf.totalAmount = targetTotal;
        }
      }

      if (
        newlyJoinedUserId &&
        ord.userId !== newlyJoinedUserId &&
        isFeeBearingForUser &&
        targetFee < prevFee
      ) {
        notifications.push({
          userId: ord.userId,
          campusId,
          title: `Delivery Charge Split (${slotLabel})`,
          message: `Another student joined your ${slotLabel} slot! Your delivery charge split equally across ${splitCount} students: ₹${prevFee} → ₹${targetFee} (Saved ₹${savings}).`,
        });
      }
    }

    updatedOrdersById.set(ord.id, {
      ...ord,
      regularDeliveryFee: baseFee,
      deliveryFee: targetFee,
      deliverySavings: targetSavings,
      deliverySplitCount: splitCount,
      totalAmount: targetTotal,
    });
  }

  return { splitCount, splitFee, savings, updatedOrdersById, notifications };
}

function ensureLocalSlotsForCampus(campusId: string): DeliverySlot[] {
  if (!Array.isArray(localStore.deliverySlots)) {
    localStore.deliverySlots = [];
  }
  if (!Array.isArray(localStore.deliveryBatches)) {
    localStore.deliveryBatches = [];
  }
  const existing = localStore.deliverySlots.filter((s) => s.campusId === campusId);
  if (existing.length > 0) return existing;
  const generated = buildDefaultSlotsForCampuses([{ id: campusId }]);
  localStore.deliverySlots.push(...generated);
  return generated;
}

function isSlotExpiredOrUnavailable(slot: Pick<DeliverySlot, 'isAvailable' | 'expiresAt'>): boolean {
  if (!slot.isAvailable) return true;
  if (slot.expiresAt && new Date(slot.expiresAt).getTime() <= Date.now()) return true;
  return false;
}

async function resolveCampusName(
  campusId: string,
  session?: mongoose.ClientSession | null
): Promise<string> {
  if (isMongoConnected()) {
    const campus = await CampusModel.findOne({ id: campusId })
      .session(session || null)
      .lean();
    return campus?.collegeName || campusId;
  }
  return localStore.campuses.find((c) => c.id === campusId)?.collegeName || campusId;
}

async function ensureMongoSlotsForCampus(campusId: string): Promise<void> {
  const count = await DeliverySlotModel.countDocuments({ campusId });
  if (count > 0) return;
  const campusExists = await CampusModel.findOne({ id: campusId }).lean();
  if (!campusExists) return;
  const defaults = buildDefaultSlotsForCampuses([{ id: campusId }]);
  await Promise.all(
    defaults.map((slot) =>
      DeliverySlotModel.updateOne(
        { id: slot.id },
        { $setOnInsert: { ...slot, _id: slot.id } },
        { upsert: true }
      )
    )
  );
}

async function resolveValidDeliverySlot(
  campusId: string,
  deliverySlotId: string,
  session?: mongoose.ClientSession | null
): Promise<DeliverySlot> {
  const trimmedId = deliverySlotId.trim();
  if (!trimmedId) {
    throw new ApiError(400, 'Please select an available Campus Crave delivery slot.');
  }
  if (isMongoConnected()) {
    const doc = await DeliverySlotModel.findOne({ id: trimmedId, campusId })
      .session(session || null)
      .lean();
    if (!doc) {
      throw new ApiError(400, 'Selected delivery slot does not belong to this campus or was not found.');
    }
    const slot = stripMongoDoc(doc as unknown as Record<string, unknown>) as unknown as DeliverySlot;
    if (!slot.isAvailable) {
      throw new ApiError(400, `Delivery slot "${slot.label}" is currently unavailable.`);
    }
    if (slot.expiresAt && new Date(slot.expiresAt).getTime() <= Date.now()) {
      throw new ApiError(400, `Delivery slot "${slot.label}" has expired.`);
    }
    return slot;
  }

  ensureLocalSlotsForCampus(campusId);
  const localSlot = (localStore.deliverySlots || []).find(
    (s) => s.id === trimmedId && s.campusId === campusId
  );
  if (!localSlot) {
    throw new ApiError(400, 'Selected delivery slot does not belong to this campus or was not found.');
  }
  if (!localSlot.isAvailable) {
    throw new ApiError(400, `Delivery slot "${localSlot.label}" is currently unavailable.`);
  }
  if (localSlot.expiresAt && new Date(localSlot.expiresAt).getTime() <= Date.now()) {
    throw new ApiError(400, `Delivery slot "${localSlot.label}" has expired.`);
  }
  return localSlot;
}

async function pickFirstAvailableSlotIfPresent(
  campusId: string,
  session?: mongoose.ClientSession | null
): Promise<DeliverySlot | null> {
  if (isMongoConnected()) {
    const docs = await DeliverySlotModel.find({ campusId, isAvailable: true })
      .sort({ startHour: 1 })
      .session(session || null)
      .lean();
    const mapped = docs.map(
      (d) => stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as DeliverySlot
    );
    return mapped.find((s) => !isSlotExpiredOrUnavailable(s)) || null;
  }
  const slots = ensureLocalSlotsForCampus(campusId);
  return slots
    .slice()
    .sort((a, b) => a.startHour - b.startHour)
    .find((s) => !isSlotExpiredOrUnavailable(s)) || null;
}

async function assignOrderToBatchAtomic(params: {
  orderId: string;
  campusId: string;
  slot: DeliverySlot;
  session?: mongoose.ClientSession | null;
}): Promise<{ batch: DeliveryBatch; batchOrderCount: number; confirmedOrdersCount: number }> {
  const { orderId, campusId, slot, session } = params;
  const nowIso = new Date().toISOString();

  if (isMongoConnected()) {
    const incremented = await DeliveryBatchModel.findOneAndUpdate(
      {
        campusId,
        deliverySlotId: slot.id,
        status: 'OPEN',
        orderCount: { $lt: MAX_DELIVERY_BATCH_SIZE },
        orderIds: { $ne: orderId },
      },
      {
        $inc: { orderCount: 1 },
        $push: { orderIds: orderId },
        $set: { updatedAt: nowIso },
      },
      {
        sort: { batchNumber: 1 },
        new: true,
        session: session || undefined,
      }
    ).lean();

    let batchDoc: DeliveryBatch;
    if (incremented) {
      batchDoc = stripMongoDoc(
        incremented as unknown as Record<string, unknown>
      ) as unknown as DeliveryBatch;
      if (batchDoc.orderCount >= MAX_DELIVERY_BATCH_SIZE && batchDoc.status !== 'FULL') {
        await DeliveryBatchModel.updateOne(
          { id: batchDoc.id, orderCount: { $gte: MAX_DELIVERY_BATCH_SIZE } },
          { $set: { status: 'FULL', updatedAt: nowIso } },
          { session: session || undefined }
        );
        batchDoc = { ...batchDoc, status: 'FULL' };
      }
    } else {
      const latest = await DeliveryBatchModel.findOne({
        campusId,
        deliverySlotId: slot.id,
      })
        .sort({ batchNumber: -1 })
        .session(session || null)
        .lean();
      const nextBatchNumber = (latest?.batchNumber || 0) + 1;
      const slotSuffix = slot.id.startsWith(`slot-${campusId}-`)
        ? slot.id.slice(`slot-${campusId}-`.length)
        : slot.id;
      const batchId = `batch-${campusId}-${slotSuffix}-${String(nextBatchNumber).padStart(2, '0')}`;
      const newBatch: DeliveryBatch = {
        id: batchId,
        campusId,
        deliverySlotId: slot.id,
        deliverySlotLabel: slot.label,
        batchNumber: nextBatchNumber,
        maxCapacity: MAX_DELIVERY_BATCH_SIZE,
        orderCount: 1,
        orderIds: [orderId],
        status: 'OPEN',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await DeliveryBatchModel.create([{ ...newBatch, _id: batchId }], {
        session: session || undefined,
      });
      batchDoc = newBatch;
    }

    const updatedSlot = await DeliverySlotModel.findOneAndUpdate(
      { id: slot.id },
      { $inc: { confirmedOrdersCount: 1 } },
      { new: true, session: session || undefined }
    ).lean();

    return {
      batch: batchDoc,
      batchOrderCount: batchDoc.orderCount,
      confirmedOrdersCount: updatedSlot?.confirmedOrdersCount ?? slot.confirmedOrdersCount + 1,
    };
  }

  ensureLocalSlotsForCampus(campusId);
  const batches = localStore.deliveryBatches || (localStore.deliveryBatches = []);
  let target = batches
    .filter(
      (b) =>
        b.campusId === campusId &&
        b.deliverySlotId === slot.id &&
        b.status === 'OPEN' &&
        b.orderCount < MAX_DELIVERY_BATCH_SIZE &&
        !b.orderIds.includes(orderId)
    )
    .sort((a, b) => a.batchNumber - b.batchNumber)[0];

  if (target) {
    target.orderIds.push(orderId);
    target.orderCount = target.orderIds.length;
    target.updatedAt = nowIso;
    if (target.orderCount >= MAX_DELIVERY_BATCH_SIZE) {
      target.status = 'FULL';
    }
  } else {
    const sameKey = batches.filter((b) => b.campusId === campusId && b.deliverySlotId === slot.id);
    const nextBatchNumber =
      sameKey.reduce((max, b) => Math.max(max, b.batchNumber), 0) + 1;
    const slotSuffix = slot.id.startsWith(`slot-${campusId}-`)
      ? slot.id.slice(`slot-${campusId}-`.length)
      : slot.id;
    const batchId = `batch-${campusId}-${slotSuffix}-${String(nextBatchNumber).padStart(2, '0')}`;
    target = {
      id: batchId,
      campusId,
      deliverySlotId: slot.id,
      deliverySlotLabel: slot.label,
      batchNumber: nextBatchNumber,
      maxCapacity: MAX_DELIVERY_BATCH_SIZE,
      orderCount: 1,
      orderIds: [orderId],
      status: 'OPEN',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    batches.push(target);
  }

  const localSlot = (localStore.deliverySlots || []).find((s) => s.id === slot.id);
  if (localSlot) {
    localSlot.confirmedOrdersCount = (localSlot.confirmedOrdersCount || 0) + 1;
  }

  return {
    batch: { ...target, orderIds: [...target.orderIds] },
    batchOrderCount: target.orderCount,
    confirmedOrdersCount: localSlot?.confirmedOrdersCount ?? slot.confirmedOrdersCount + 1,
  };
}

async function releaseOrderFromBatchAtomic(params: {
  orderId: string;
  campusId: string;
  deliverySlotId?: string;
  batchId?: string;
  session?: mongoose.ClientSession | null;
}): Promise<void> {
  const { orderId, campusId, deliverySlotId, batchId, session } = params;
  if (!deliverySlotId && !batchId) return;
  const nowIso = new Date().toISOString();

  if (isMongoConnected()) {
    let releasedSlotId = deliverySlotId;
    if (batchId) {
      const updatedBatch = await DeliveryBatchModel.findOneAndUpdate(
        { id: batchId, orderIds: orderId },
        {
          $pull: { orderIds: orderId },
          $inc: { orderCount: -1 },
          $set: { updatedAt: nowIso },
        },
        { new: true, session: session || undefined }
      ).lean();
      if (updatedBatch) {
        releasedSlotId = updatedBatch.deliverySlotId;
        const clampedCount = Math.max(0, updatedBatch.orderCount);
        if (
          clampedCount !== updatedBatch.orderCount ||
          (clampedCount < MAX_DELIVERY_BATCH_SIZE && updatedBatch.status === 'FULL')
        ) {
          await DeliveryBatchModel.updateOne(
            { id: batchId },
            {
              $set: {
                orderCount: clampedCount,
                status: clampedCount >= MAX_DELIVERY_BATCH_SIZE ? 'FULL' : 'OPEN',
                updatedAt: nowIso,
              },
            },
            { session: session || undefined }
          );
        }
        if (releasedSlotId) {
          await DeliverySlotModel.updateOne(
            { id: releasedSlotId, confirmedOrdersCount: { $gt: 0 } },
            { $inc: { confirmedOrdersCount: -1 } },
            { session: session || undefined }
          );
        }
      }
      return;
    }
    if (releasedSlotId) {
      await DeliverySlotModel.updateOne(
        { id: releasedSlotId, confirmedOrdersCount: { $gt: 0 } },
        { $inc: { confirmedOrdersCount: -1 } },
        { session: session || undefined }
      );
    }
    return;
  }

  ensureLocalSlotsForCampus(campusId);
  const batches = localStore.deliveryBatches || [];
  const batch = batches.find(
    (b) => (batchId ? b.id === batchId : b.deliverySlotId === deliverySlotId) && b.orderIds.includes(orderId)
  );
  if (batch) {
    batch.orderIds = batch.orderIds.filter((id) => id !== orderId);
    batch.orderCount = batch.orderIds.length;
    batch.status = batch.orderCount >= MAX_DELIVERY_BATCH_SIZE ? 'FULL' : 'OPEN';
    batch.updatedAt = nowIso;
    const slot = (localStore.deliverySlots || []).find((s) => s.id === batch.deliverySlotId);
    if (slot) {
      slot.confirmedOrdersCount = Math.max(0, (slot.confirmedOrdersCount || 0) - 1);
    }
  }
}

export async function getCampusCraveSlotsAction(
  actor: DemoUser | null,
  campusId?: string
): Promise<{
  slots: DeliverySlot[];
  batches: DeliveryBatch[];
  pricing: CampusCravePricingConfig;
}> {
  const targetCampus =
    actor && actor.role === 'STUDENT'
      ? actor.campusId
      : campusId || actor?.campusId || 'iit-madras';

  if (isMongoConnected()) {
    await ensureMongoSlotsForCampus(targetCampus);
    const [slotDocs, batchDocs, activeOrderDocs] = await Promise.all([
      DeliverySlotModel.find({ campusId: targetCampus }).sort({ startHour: 1 }).lean(),
      DeliveryBatchModel.find({ campusId: targetCampus })
        .sort({ deliverySlotId: 1, batchNumber: 1 })
        .lean(),
      OrderModel.find({ campusId: targetCampus, status: { $ne: 'CANCELLED' }, batchId: { $exists: true } })
        .select({ batchId: 1, userId: 1, status: 1 })
        .lean(),
    ]);
    const mappedBatches = batchDocs.map(
      (d) => stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as DeliveryBatch
    );
    const mappedOrders = activeOrderDocs.map((o) => ({
      batchId: o.batchId,
      userId: o.userId,
      status: o.status,
    }));
    return {
      slots: slotDocs.map(
        (d) => stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as DeliverySlot
      ),
      batches: enrichBatchesWithSplitMeta(mappedBatches, mappedOrders, actor?.id),
      pricing: getCampusCraveDeliveryPricing(),
    };
  }

  ensureLocalSlotsForCampus(targetCampus);
  const slots = (localStore.deliverySlots || [])
    .filter((s) => s.campusId === targetCampus)
    .sort((a, b) => a.startHour - b.startHour);
  const rawBatches = (localStore.deliveryBatches || [])
    .filter((b) => b.campusId === targetCampus)
    .sort((a, b) => a.batchNumber - b.batchNumber)
    .map((b) => structuredClone(b));
  const batches = enrichBatchesWithSplitMeta(rawBatches, localStore.orders, actor?.id);
  return {
    slots: structuredClone(slots),
    batches,
    pricing: getCampusCraveDeliveryPricing(),
  };
}

export async function updateDeliverySlotStatusAction(
  actor: DemoUser,
  slotId: string,
  patch: { isAvailable?: boolean; expiresAt?: string | null }
): Promise<DeliverySlot> {
  if (actor.role !== 'CAMPUS_ADMIN' && actor.role !== 'PLATFORM_ADMIN') {
    throw new ApiError(403, 'Only administrators can update delivery slot availability.');
  }

  if (isMongoConnected()) {
    const existing = await DeliverySlotModel.findOne({ id: slotId }).lean();
    if (!existing) throw new ApiError(404, 'Delivery slot not found.');
    if (actor.role === 'CAMPUS_ADMIN' && existing.campusId !== actor.campusId) {
      throw new ApiError(403, 'Campus Admins can only manage slots for their assigned campus.');
    }
    const updateOps: Record<string, unknown> = {};
    const unsetOps: Record<string, unknown> = {};
    if (typeof patch.isAvailable === 'boolean') updateOps.isAvailable = patch.isAvailable;
    if (patch.expiresAt === null) {
      unsetOps.expiresAt = '';
    } else if (typeof patch.expiresAt === 'string') {
      updateOps.expiresAt = patch.expiresAt;
    }
    const updated = await DeliverySlotModel.findOneAndUpdate(
      { id: slotId },
      {
        ...(Object.keys(updateOps).length > 0 ? { $set: updateOps } : {}),
        ...(Object.keys(unsetOps).length > 0 ? { $unset: unsetOps } : {}),
      },
      { new: true }
    ).lean();
    if (!updated) throw new ApiError(404, 'Delivery slot not found.');
    broadcastRealtimeEvent('crave:update', { campusId: existing.campusId, slotId });
    return stripMongoDoc(updated as unknown as Record<string, unknown>) as unknown as DeliverySlot;
  }

  const slot = (localStore.deliverySlots || []).find((s) => s.id === slotId);
  if (!slot) throw new ApiError(404, 'Delivery slot not found.');
  if (actor.role === 'CAMPUS_ADMIN' && slot.campusId !== actor.campusId) {
    throw new ApiError(403, 'Campus Admins can only manage slots for their assigned campus.');
  }
  if (typeof patch.isAvailable === 'boolean') slot.isAvailable = patch.isAvailable;
  if (patch.expiresAt === null) {
    delete slot.expiresAt;
  } else if (typeof patch.expiresAt === 'string') {
    slot.expiresAt = patch.expiresAt;
  }
  broadcastRealtimeEvent('crave:update', { campusId: slot.campusId, slotId });
  return structuredClone(slot);
}

// ---------- PUBLIC CATALOG & ROLE-SCOPED WORKSPACE ----------

export async function getPublicLandingCatalog(): Promise<EcosystemState> {
  if (isMongoConnected()) {
    const [
      campuses,
      restaurants,
      menuItems,
      cravings,
      foodDrops,
      coupons,
      campaigns,
      posts,
      polls,
      reviews,
      deliverySlots,
      deliveryBatches,
      activeBatchOrderDocs,
    ] = await Promise.all([
      CampusModel.find().lean(),
      RestaurantModel.find({ approved: true }).lean(),
      MenuItemModel.find().sort({ createdAt: -1, id: 1 }).lean(),
      CravingModel.find().sort({ createdAt: -1 }).lean(),
      FoodDropModel.find().sort({ createdAt: -1 }).lean(),
      CouponModel.find().lean(),
      CampaignModel.find({ status: 'ACTIVE' }).lean(),
      CommunityPostModel.find().sort({ createdAt: -1 }).lean(),
      CommunityPollModel.find().sort({ createdAt: -1 }).lean(),
      FoodReviewModel.find({ moderationStatus: 'VISIBLE' }).sort({ createdAt: -1 }).lean(),
      DeliverySlotModel.find().sort({ startHour: 1 }).lean(),
      DeliveryBatchModel.find().sort({ deliverySlotId: 1, batchNumber: 1 }).lean(),
      OrderModel.find({ status: { $ne: 'CANCELLED' }, batchId: { $exists: true } })
        .select({ batchId: 1, userId: 1, status: 1 })
        .lean(),
    ]);

    const rawPublicBatches = deliveryBatches.map(
      (d) => stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as DeliveryBatch
    );
    const activeBatchOrders = activeBatchOrderDocs.map((o) => ({
      batchId: o.batchId,
      userId: o.userId,
      status: o.status,
    }));

    return {
      campuses: campuses.map((d) => stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as Campus),
      users: [],
      restaurants: restaurants.map((d) =>
        stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as Restaurant
      ),
      menuItems: sortMenuItemsConsistently(
        menuItems.map((d) =>
          stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as MenuItem
        )
      ),
      cravings: cravings.map((d) => stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as Craving),
      foodDrops: foodDrops.map((d) => {
        const drop = stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as FoodDrop;
        // Do not leak individual student names on public unauthenticated catalog
        return { ...drop, confirmations: [] };
      }),
      orders: [],
      coupons: coupons.map((d) => stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as Coupon),
      communityPosts: posts.map((d) =>
        stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as CommunityPost
      ),
      communityPolls: polls.map((d) =>
        stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as CommunityPoll
      ),
      notifications: [],
      manualExpenses: [],
      campaigns: campaigns.map((d) =>
        stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as Campaign
      ),
      supportTickets: [],
      reviews: reviews.map((d) =>
        stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as FoodReview
      ),
      deliverySlots: deliverySlots.map((d) =>
        stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as DeliverySlot
      ),
      deliveryBatches: enrichBatchesWithSplitMeta(rawPublicBatches, activeBatchOrders),
      craveDeliveryPricing: getCampusCraveDeliveryPricing(),
    };
  }

  return {
    campuses: structuredClone(localStore.campuses),
    users: [],
    restaurants: structuredClone(localStore.restaurants.filter((r) => r.approved)),
    menuItems: structuredClone(localStore.menuItems),
    cravings: structuredClone(localStore.cravings),
    foodDrops: localStore.foodDrops.map((d) => ({ ...structuredClone(d), confirmations: [] })),
    orders: [],
    coupons: structuredClone(localStore.coupons),
    communityPosts: structuredClone(localStore.communityPosts),
    communityPolls: structuredClone(localStore.communityPolls),
    notifications: [],
    manualExpenses: [],
    campaigns: structuredClone((localStore.campaigns || []).filter((c) => c.status === 'ACTIVE')),
    supportTickets: [],
    reviews: structuredClone((localStore.reviews || []).filter((r) => r.moderationStatus === 'VISIBLE')),
    deliverySlots: structuredClone(localStore.deliverySlots || []),
    deliveryBatches: enrichBatchesWithSplitMeta(
      (localStore.deliveryBatches || []).map((b) => structuredClone(b)),
      localStore.orders
    ),
    craveDeliveryPricing: getCampusCraveDeliveryPricing(),
  };
}

export async function getScopedWorkspaceState(
  user: DemoUser,
  includeDemoUsers: boolean
): Promise<EcosystemState> {
  let raw: EcosystemState;

  if (isMongoConnected()) {
    const [
      campuses,
      users,
      restaurants,
      menuItems,
      cravings,
      foodDrops,
      orders,
      coupons,
      communityPosts,
      communityPolls,
      notifications,
      manualExpenses,
      campaigns,
      supportTickets,
      reviews,
      deliverySlots,
      deliveryBatches,
    ] = await Promise.all([
      CampusModel.find().lean(),
      UserModel.find().lean(),
      RestaurantModel.find().lean(),
      MenuItemModel.find().sort({ createdAt: -1, id: 1 }).lean(),
      CravingModel.find().sort({ createdAt: -1 }).lean(),
      FoodDropModel.find().sort({ createdAt: -1 }).lean(),
      OrderModel.find().sort({ createdAt: -1 }).lean(),
      CouponModel.find().lean(),
      CommunityPostModel.find().sort({ createdAt: -1 }).lean(),
      CommunityPollModel.find().sort({ createdAt: -1 }).lean(),
      NotificationModel.find().sort({ createdAt: -1 }).lean(),
      BudgetExpenseModel.find({ userId: user.id }).sort({ createdAt: -1 }).lean(),
      CampaignModel.find().sort({ createdAt: -1 }).lean(),
      SupportTicketModel.find().sort({ createdAt: -1 }).lean(),
      FoodReviewModel.find().sort({ createdAt: -1 }).lean(),
      DeliverySlotModel.find().sort({ startHour: 1 }).lean(),
      DeliveryBatchModel.find().sort({ deliverySlotId: 1, batchNumber: 1 }).lean(),
    ]);

    raw = {
      campuses: campuses.map((d) => stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as Campus),
      users: users.map((d) =>
        sanitizePublicUser(stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as DemoUser)
      ),
      restaurants: restaurants.map((d) =>
        stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as Restaurant
      ),
      menuItems: sortMenuItemsConsistently(
        menuItems.map((d) =>
          stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as MenuItem
        )
      ),
      cravings: cravings.map((d) => stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as Craving),
      foodDrops: foodDrops.map((d) => stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as FoodDrop),
      orders: orders.map((d) => stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as Order),
      coupons: coupons.map((d) => stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as Coupon),
      communityPosts: communityPosts.map((d) =>
        stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as CommunityPost
      ),
      communityPolls: communityPolls.map((d) =>
        stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as CommunityPoll
      ),
      notifications: notifications.map((d) =>
        stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as AppNotification
      ),
      manualExpenses: manualExpenses.map((d) =>
        stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as BudgetExpense
      ),
      campaigns: campaigns.map((d) =>
        stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as Campaign
      ),
      supportTickets: supportTickets.map((d) =>
        stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as SupportTicket
      ),
      reviews: reviews.map((d) =>
        stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as FoodReview
      ),
      deliverySlots: deliverySlots.map((d) =>
        stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as DeliverySlot
      ),
      deliveryBatches: deliveryBatches.map((d) =>
        stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as DeliveryBatch
      ),
    };
  } else {
    raw = structuredClone(localStore);
  }

  // Enforce strict role-based & campus-scoped filtering at API response boundary
  const scopedUsers =
    user.role === 'PLATFORM_ADMIN' || includeDemoUsers
      ? raw.users.map(sanitizePublicUser)
      : user.role === 'CAMPUS_ADMIN'
      ? raw.users.filter((u) => u.campusId === user.campusId || u.id === user.id).map(sanitizePublicUser)
      : [sanitizePublicUser(raw.users.find((u) => u.id === user.id) || user)];

  const scopedRestaurants =
    user.role === 'PLATFORM_ADMIN'
      ? raw.restaurants
      : user.role === 'RESTAURANT_PARTNER'
      ? raw.restaurants.filter((r) => r.approved || r.id === user.restaurantId)
      : user.role === 'CAMPUS_ADMIN'
      ? raw.restaurants.filter(
          (r) => r.campusId === user.campusId || r.servedCampusIds.includes(user.campusId)
        )
      : raw.restaurants.filter((r) => r.approved);

  const scopedOrders =
    user.role === 'PLATFORM_ADMIN'
      ? raw.orders
      : user.role === 'CAMPUS_ADMIN'
      ? raw.orders.filter((o) => o.campusId === user.campusId)
      : user.role === 'RESTAURANT_PARTNER'
      ? raw.orders.filter((o) => o.restaurantId === user.restaurantId || o.userId === user.id)
      : raw.orders.filter((o) => o.userId === user.id);

  const scopedNotifications = raw.notifications.filter(
    (n) => n.userId === user.id || n.userId === 'ALL'
  );

  const scopedTickets = (raw.supportTickets || []).filter((t) =>
    user.role === 'PLATFORM_ADMIN'
      ? true
      : user.role === 'CAMPUS_ADMIN'
      ? t.campusId === user.campusId
      : t.userId === user.id
  );

  const scopedExpenses = (raw.manualExpenses || []).filter((e) => e.userId === user.id);
  const scopedReviews = (raw.reviews || []).filter((r) =>
    user.role === 'PLATFORM_ADMIN'
      ? true
      : user.role === 'CAMPUS_ADMIN'
      ? r.campusId === user.campusId || r.moderationStatus === 'VISIBLE'
      : user.role === 'RESTAURANT_PARTNER'
      ? r.restaurantId === user.restaurantId || r.moderationStatus === 'VISIBLE'
      : r.moderationStatus === 'VISIBLE' || r.userId === user.id
  );
  const auditLogs =
    user.role === 'CAMPUS_ADMIN' || user.role === 'PLATFORM_ADMIN'
      ? await getAuditLogsForActor(user)
      : [];

  const scopedSlots = (raw.deliverySlots || []).filter((s) =>
    user.role === 'PLATFORM_ADMIN' ? true : s.campusId === user.campusId
  );

  const scopedBatches = enrichBatchesWithSplitMeta(
    (raw.deliveryBatches || []).filter((b) =>
      user.role === 'PLATFORM_ADMIN' ? true : b.campusId === user.campusId
    ),
    raw.orders,
    user.id
  );

  return {
    ...raw,
    users: scopedUsers,
    restaurants: scopedRestaurants,
    orders: scopedOrders,
    notifications: scopedNotifications,
    manualExpenses: scopedExpenses,
    supportTickets: scopedTickets,
    reviews: scopedReviews,
    auditLogs,
    deliverySlots: scopedSlots,
    deliveryBatches: scopedBatches,
    craveDeliveryPricing: getCampusCraveDeliveryPricing(),
  };
}

// ---------- ORDERS & DISCOVERY ----------

export async function createOrdersFromCart(
  user: DemoUser,
  input: {
    items: { menuItemId: string; quantity: number; selectedAddonIds?: string[] }[];
    fulfilmentType: 'DELIVERY' | 'PICKUP';
    deliveryAddress: string;
    couponCode?: string;
    paymentMethod?: 'UPI_DEMO' | 'STUDENT_WALLET' | 'PAY_AT_PICKUP';
    campusId?: string;
    campusCraveCoordinated?: boolean;
    deliverySlotId?: string;
  }
): Promise<Order[]> {
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new ApiError(400, 'Your cart is empty.');
  }
  const campusId = input.campusId || user.campusId;
  if (user.role === 'STUDENT' && input.campusId && input.campusId !== user.campusId) {
    throw new ApiError(403, 'Students can only place orders for their assigned active campus.');
  }

  const hasSelectedSlot = Boolean(input.deliverySlotId?.trim());
  const isCoordinatedCraveDelivery = Boolean(input.campusCraveCoordinated || hasSelectedSlot);
  if (input.campusCraveCoordinated && !hasSelectedSlot) {
    throw new ApiError(400, 'Please select a delivery slot for Campus Crave coordinated delivery.');
  }

  const pricing = getCampusCraveDeliveryPricing();
  const lockKey = hasSelectedSlot
    ? `batch:${campusId}:${input.deliverySlotId!.trim()}`
    : input.couponCode?.trim()
    ? `coupon:${input.couponCode.trim().toUpperCase()}`
    : `checkout:${user.id}`;

  return withEntityLock(lockKey, async () => {
    const resolvedSlot = hasSelectedSlot
      ? await resolveValidDeliverySlot(campusId, input.deliverySlotId!)
      : null;
    const campusName = await resolveCampusName(campusId);

    const catalogItems: MenuItem[] = isMongoConnected()
      ? ((await MenuItemModel.find({
          id: { $in: input.items.map((i) => i.menuItemId) },
        }).lean()) as unknown as MenuItem[])
      : localStore.menuItems;

    const restIdsNeeded = Array.from(
      new Set(
        input.items
          .map((e) => catalogItems.find((m) => m.id === e.menuItemId)?.restaurantId)
          .filter((x): x is string => Boolean(x))
      )
    );
    const validRests: Restaurant[] = isMongoConnected()
      ? ((await RestaurantModel.find({ id: { $in: restIdsNeeded } }).lean()) as unknown as Restaurant[])
      : localStore.restaurants;

    const grouped = new Map<
      string,
      { restaurantName: string; items: { menuItem: MenuItem; qty: number; unitPrice: number; selectedAddons: string[] }[] }
    >();
    for (const entry of input.items) {
      const qty = Math.max(1, Math.min(20, Math.round(entry.quantity || 1)));
      const dbItem = catalogItems.find((m) => m.id === entry.menuItemId);
      if (!dbItem) throw new ApiError(400, `Menu item "${entry.menuItemId}" not found.`);
      if (!dbItem.isAvailable) {
        throw new ApiError(400, `${dbItem.name} is currently marked unavailable.`);
      }
      const rest = validRests.find((r) => r.id === dbItem.restaurantId);
      if (rest && !rest.approved && user.role !== 'PLATFORM_ADMIN') {
        throw new ApiError(400, `${dbItem.restaurantName} is not currently approved for orders.`);
      }
      const requestedAddonIds = Array.isArray(entry.selectedAddonIds) ? entry.selectedAddonIds : [];
      const matchedAddons = (dbItem.addons || []).filter((a) => requestedAddonIds.includes(a.id));
      const addonTotal = matchedAddons.reduce((s, a) => s + a.price, 0);
      const unitPrice = dbItem.price + addonTotal;
      const selectedAddons = matchedAddons.map((a) => `${a.name} (+₹${a.price})`);

      const existing = grouped.get(dbItem.restaurantId);
      if (existing) {
        existing.items.push({ menuItem: dbItem, qty, unitPrice, selectedAddons });
      } else {
        grouped.set(dbItem.restaurantId, {
          restaurantName: dbItem.restaurantName,
          items: [{ menuItem: dbItem, qty, unitPrice, selectedAddons }],
        });
      }
    }

    let coupon: Coupon | null = null;
    if (input.couponCode?.trim()) {
      const code = input.couponCode.trim().toUpperCase();
      const foundCoupon = isMongoConnected()
        ? ((await CouponModel.findOne({ code }).lean()) as unknown as Coupon | null)
        : localStore.coupons.find((c) => c.code.toUpperCase() === code) || null;
      if (!foundCoupon) throw new ApiError(400, `Coupon "${code}" does not exist.`);
      const expStr = foundCoupon.expiresAt.includes('T')
        ? foundCoupon.expiresAt
        : `${foundCoupon.expiresAt}T23:59:59`;
      if (new Date(expStr) <= new Date()) {
        throw new ApiError(400, `Coupon "${code}" has expired.`);
      }
      if (foundCoupon.usedCount >= foundCoupon.redemptionLimit) {
        throw new ApiError(400, `Coupon "${code}" redemption limit reached.`);
      }
      if (foundCoupon.studentPassOnly && !user.studentPassActive) {
        throw new ApiError(403, `Coupon "${code}" requires an active Student Pass.`);
      }
      coupon = foundCoupon;
    }

    const createdOrders: Order[] = [];
    let couponAppliedOnce = false;
    let totalDiscountGiven = 0;
    const preparedOrders: Order[] = [];

    let orderIdx = 0;
    for (const [restaurantId, group] of grouped.entries()) {
      const subtotal = group.items.reduce((s, e) => s + e.unitPrice * e.qty, 0);
      let discount = 0;

      if (coupon && !couponAppliedOnce) {
        const eligible =
          coupon.eligibleRestaurantIds.length === 0 ||
          coupon.eligibleRestaurantIds.includes(restaurantId);
        if (eligible && subtotal >= coupon.minOrderAmount) {
          discount =
            coupon.discountType === 'FLAT'
              ? Math.min(coupon.discountValue, coupon.maxDiscount, subtotal)
              : Math.min(
                  Math.round((subtotal * coupon.discountValue) / 100),
                  coupon.maxDiscount,
                  subtotal
                );
          couponAppliedOnce = true;
        }
      }

      const regularDeliveryFee = orderIdx === 0 ? pricing.regularDeliveryFee : 0;
      const deliveryFee = regularDeliveryFee;
      const deliverySavings = 0;
      const totalAmount = Math.max(0, subtotal - discount) + deliveryFee;
      totalDiscountGiven += discount;
      const orderId = `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const nowIso = new Date().toISOString();
      preparedOrders.push({
        id: orderId,
        userId: user.id,
        userName: user.name,
        campusId,
        campusName,
        restaurantId,
        restaurantName: group.restaurantName,
        items: group.items.map((e) => ({
          menuItemId: e.menuItem.id,
          name: e.menuItem.name,
          price: e.unitPrice,
          quantity: e.qty,
          isVeg: e.menuItem.isVeg,
          category: e.menuItem.category,
          selectedAddons: e.selectedAddons,
        })),
        subtotal,
        discount,
        regularDeliveryFee,
        deliveryFee,
        deliverySavings,
        deliverySplitCount: 1,
        totalAmount,
        couponCode: discount > 0 ? coupon?.code : undefined,
        fulfilmentType: input.fulfilmentType,
        deliveryAddress: input.deliveryAddress.trim() || 'Campus Gate Pickup',
        deliverySlotId: resolvedSlot?.id,
        deliverySlotLabel: resolvedSlot?.label,
        estimatedDeliveryWindow: resolvedSlot?.label,
        campusCraveCoordinated: isCoordinatedCraveDelivery,
        paymentMethod: input.paymentMethod || 'UPI_DEMO',
        paymentStatus: 'SIMULATED_PAID',
        status: 'PLACED',
        isSimulatedDemo: true,
        createdAt: nowIso,
        dayLabel: new Date().toLocaleDateString('en-IN', { weekday: 'short' }),
      });
      orderIdx += 1;
    }

    if (coupon && !couponAppliedOnce) {
      throw new ApiError(
        400,
        `Coupon ${coupon.code} is not valid for the selected restaurant(s) or minimum order ₹${coupon.minOrderAmount}.`
      );
    }

    const earnedPts = preparedOrders.length * 25;
    const splitNotifications: PendingSplitNotification[] = [];

    if (isMongoConnected()) {
      await runInMongoTransaction(async (session) => {
        if (coupon && couponAppliedOnce) {
          const claimedCoupon = await CouponModel.findOneAndUpdate(
            { id: coupon.id, usedCount: { $lt: coupon.redemptionLimit } },
            { $inc: { usedCount: 1 } },
            { new: true, session: session || undefined }
          ).lean();
          if (!claimedCoupon) {
            throw new ApiError(409, `Coupon "${coupon.code}" redemption limit reached.`);
          }
        }
        const affectedBatchIds = new Set<string>();
        for (const order of preparedOrders) {
          if (resolvedSlot) {
            const batchResult = await assignOrderToBatchAtomic({
              orderId: order.id,
              campusId,
              slot: resolvedSlot,
              session,
            });
            order.batchId = batchResult.batch.id;
            order.batchNumber = batchResult.batch.batchNumber;
            order.batchOrderCount = batchResult.batchOrderCount;
            order.batchMaxCapacity = batchResult.batch.maxCapacity;
            affectedBatchIds.add(batchResult.batch.id);
          }
          await OrderModel.create([{ ...order, _id: order.id }], { session: session || undefined });
          await PaymentModel.create(
            [
              {
                _id: `pay-${order.id}`,
                id: `pay-${order.id}`,
                referenceType: 'ORDER',
                referenceId: order.id,
                userId: user.id,
                campusId,
                amount: order.totalAmount,
                paymentMethod: order.paymentMethod || 'UPI_DEMO',
                status: 'SIMULATED_PAID',
                createdAt: order.createdAt,
              },
            ],
            { session: session || undefined }
          );
          createdOrders.push(order);
        }

        if (resolvedSlot && affectedBatchIds.size > 0) {
          for (const batchId of affectedBatchIds) {
            const rebalanced = await rebalanceBatchDeliveryFees({
              batchId,
              campusId,
              slotLabel: resolvedSlot.label,
              baseFee: pricing.regularDeliveryFee,
              newlyJoinedUserId: user.id,
              session,
            });
            splitNotifications.push(...rebalanced.notifications);
            for (let idx = 0; idx < createdOrders.length; idx++) {
              const updatedOrder = rebalanced.updatedOrdersById.get(createdOrders[idx].id);
              if (updatedOrder) createdOrders[idx] = updatedOrder;
            }
          }
        }

        await UserModel.updateOne(
          { id: user.id },
          { $inc: { rewardPoints: earnedPts } },
          { session: session || undefined }
        );
        await RewardLedgerModel.create(
          [
            {
              _id: `rew-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              id: `rew-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              userId: user.id,
              delta: earnedPts,
              type: 'EARNED',
              reason: `Order checkout bonus (+${earnedPts} pts)`,
              createdAt: new Date().toISOString(),
            },
          ],
          { session: session || undefined }
        );
      });
    } else {
      if (coupon && couponAppliedOnce) {
        const localC = localStore.coupons.find((c) => c.id === coupon!.id);
        if (!localC || localC.usedCount >= localC.redemptionLimit) {
          throw new ApiError(409, `Coupon "${coupon.code}" redemption limit reached.`);
        }
        localC.usedCount += 1;
      }
      const affectedBatchIds = new Set<string>();
      for (const order of preparedOrders) {
        if (resolvedSlot) {
          const batchResult = await assignOrderToBatchAtomic({
            orderId: order.id,
            campusId,
            slot: resolvedSlot,
          });
          order.batchId = batchResult.batch.id;
          order.batchNumber = batchResult.batch.batchNumber;
          order.batchOrderCount = batchResult.batchOrderCount;
          order.batchMaxCapacity = batchResult.batch.maxCapacity;
          affectedBatchIds.add(batchResult.batch.id);
        }
        localStore.orders.unshift(order);
        createdOrders.push(order);
      }
      if (resolvedSlot && affectedBatchIds.size > 0) {
        for (const batchId of affectedBatchIds) {
          const rebalanced = await rebalanceBatchDeliveryFees({
            batchId,
            campusId,
            slotLabel: resolvedSlot.label,
            baseFee: pricing.regularDeliveryFee,
            newlyJoinedUserId: user.id,
          });
          splitNotifications.push(...rebalanced.notifications);
          for (let idx = 0; idx < createdOrders.length; idx++) {
            const updatedOrder = rebalanced.updatedOrdersById.get(createdOrders[idx].id);
            if (updatedOrder) createdOrders[idx] = updatedOrder;
          }
        }
      }
      const u = localStore.users.find((x) => x.id === user.id);
      if (u) u.rewardPoints += earnedPts;
    }

    for (const sn of splitNotifications) {
      await addNotificationRecord(sn);
    }

    const firstCreated = createdOrders[0];
    const splitSummary =
      firstCreated && (firstCreated.deliverySplitCount || 1) > 1
        ? ` · Delivery split across ${firstCreated.deliverySplitCount} students: ₹${firstCreated.deliveryFee} (Saved ₹${firstCreated.deliverySavings})`
        : firstCreated && typeof firstCreated.deliveryFee === 'number'
        ? ` · Delivery ₹${firstCreated.deliveryFee}`
        : '';

    await addNotificationRecord({
      userId: user.id,
      campusId,
      title: isCoordinatedCraveDelivery
        ? `Slot Confirmed (${resolvedSlot?.label})`
        : 'Order Confirmed (Demo)',
      message: `${createdOrders.map((o) => o.restaurantName).join(', ')} received your order.${firstCreated?.batchId ? ` Batch #${firstCreated.batchNumber} (${firstCreated.batchOrderCount}/10)` : ''}${splitSummary} · +${earnedPts} pts earned${totalDiscountGiven > 0 ? ` · Coupon saved ₹${totalDiscountGiven}` : ''}.`,
    });

    broadcastRealtimeEvent('order:update', { campusId, userId: user.id });
    if (isCoordinatedCraveDelivery) {
      broadcastRealtimeEvent('crave:update', { campusId, slotId: resolvedSlot?.id });
    }
    return createdOrders;
  });
}

export async function getMyOrdersAction(actor: DemoUser): Promise<Order[]> {
  if (isMongoConnected()) {
    const docs = await OrderModel.find({ userId: actor.id })
      .sort({ createdAt: -1 })
      .lean();
    return docs.map(
      (d) => stripMongoDoc(d as unknown as Record<string, unknown>) as unknown as Order
    );
  }
  return structuredClone(
    localStore.orders
      .filter((o) => o.userId === actor.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
  );
}

export async function getOrderByIdForActorAction(
  actor: DemoUser,
  orderId: string
): Promise<Order> {
  const doc = isMongoConnected()
    ? await OrderModel.findOne({ id: orderId }).lean()
    : localStore.orders.find((o) => o.id === orderId) || null;
  if (!doc) throw new ApiError(404, 'Order not found.');
  const order = stripMongoDoc(doc as unknown as Record<string, unknown>) as unknown as Order;

  if (actor.role === 'STUDENT' && order.userId !== actor.id) {
    throw new ApiError(403, 'You can only access your own orders.');
  }
  if (
    actor.role === 'RESTAURANT_PARTNER' &&
    order.restaurantId !== actor.restaurantId &&
    order.userId !== actor.id
  ) {
    throw new ApiError(403, 'You can only access orders belonging to your kitchen.');
  }
  if (actor.role === 'CAMPUS_ADMIN' && order.campusId !== actor.campusId) {
    throw new ApiError(403, 'Campus Admins can only inspect orders within their assigned campus.');
  }
  return order;
}

export async function updateOrderStatusAction(
  actor: DemoUser,
  orderId: string,
  status: Order['status']
): Promise<Order> {
  if (isMongoConnected()) {
    const existing = await OrderModel.findOne({ id: orderId }).lean();
    if (!existing) throw new ApiError(404, 'Order not found.');
    if (
      actor.role === 'RESTAURANT_PARTNER' &&
      actor.restaurantId !== existing.restaurantId
    ) {
      throw new ApiError(403, 'You can only update orders belonging to your kitchen.');
    }
    const updated = await OrderModel.findOneAndUpdate(
      { id: orderId },
      { $set: { status } },
      { new: true }
    ).lean();
    const out = stripMongoDoc(updated as unknown as Record<string, unknown>) as unknown as Order;
    await addNotificationRecord({
      userId: out.userId,
      campusId: out.campusId,
      title: status === 'DELIVERED' ? `Delivered! Rate your meal from ${out.restaurantName}` : `Order ${status.replace(/_/g, ' ')}`,
      message:
        status === 'DELIVERED'
          ? `Enjoyed your order from ${out.restaurantName}? Submit a 5-star dish review on Orders to earn +15 pts!`
          : `Your order from ${out.restaurantName} is now ${status.replace(/_/g, ' ').toLowerCase()}.`,
    });
    broadcastRealtimeEvent('order:update', { campusId: out.campusId, orderId });
    return out;
  }

  const order = localStore.orders.find((o) => o.id === orderId);
  if (!order) throw new ApiError(404, 'Order not found.');
  if (actor.role === 'RESTAURANT_PARTNER' && actor.restaurantId !== order.restaurantId) {
    throw new ApiError(403, 'You can only update orders belonging to your kitchen.');
  }
  order.status = status;
  await addNotificationRecord({
    userId: order.userId,
    campusId: order.campusId,
    title: status === 'DELIVERED' ? `Delivered! Rate your meal from ${order.restaurantName}` : `Order ${status.replace(/_/g, ' ')}`,
    message:
      status === 'DELIVERED'
        ? `Enjoyed your order from ${order.restaurantName}? Submit a 5-star dish review on Orders to earn +15 pts!`
        : `Your order from ${order.restaurantName} is now ${status.replace(/_/g, ' ').toLowerCase()}.`,
  });
  broadcastRealtimeEvent('order:update', { campusId: order.campusId, orderId });
  return order;
}

export async function cancelOwnOrderAction(actor: DemoUser, orderId: string): Promise<Order> {
  if (isMongoConnected()) {
    const existing = await OrderModel.findOne({ id: orderId }).lean();
    if (!existing) throw new ApiError(404, 'Order not found.');
    if (existing.userId !== actor.id && actor.role !== 'PLATFORM_ADMIN') {
      throw new ApiError(403, 'You can only cancel your own orders.');
    }
    if (existing.status === 'DELIVERED' || existing.status === 'CANCELLED') {
      throw new ApiError(400, `Cannot cancel an order that is already ${existing.status}.`);
    }

    const doCancel = async () =>
      runInMongoTransaction(async (session) => {
        const updated = await OrderModel.findOneAndUpdate(
          { id: orderId, status: { $nin: ['DELIVERED', 'CANCELLED'] } },
          { $set: { status: 'CANCELLED', paymentStatus: 'SIMULATED_REFUNDED' } },
          { new: true, session: session || undefined }
        ).lean();
        if (!updated) {
          throw new ApiError(409, 'Order was already delivered or cancelled.');
        }
        await PaymentModel.updateMany(
          { referenceId: orderId },
          { $set: { status: 'SIMULATED_REFUNDED' } },
          { session: session || undefined }
        );
        if (updated.linkedDropId) {
          await PaymentModel.updateMany(
            { referenceId: updated.linkedDropId, userId: updated.userId },
            { $set: { status: 'SIMULATED_REFUNDED' } },
            { session: session || undefined }
          );
          const linkedDrop = await FoodDropModel.findOne({ id: updated.linkedDropId })
            .session(session || null)
            .lean();
          if (
            linkedDrop &&
            linkedDrop.status !== 'COMPLETED' &&
            linkedDrop.status !== 'CANCELLED_REFUNDED'
          ) {
            const matchedConf = linkedDrop.confirmations.find(
              (c) => c.orderId === updated.id || c.userId === updated.userId
            );
            const qtyRemoved = matchedConf?.quantity || 0;
            const nextConfirmedCount = Math.max(0, (linkedDrop.confirmedCount || 0) - qtyRemoved);
            const shouldReopen =
              linkedDrop.status === 'ACTIVATED' && nextConfirmedCount < linkedDrop.minOrders;
            await FoodDropModel.updateOne(
              { id: updated.linkedDropId },
              {
                $set: {
                  confirmedCount: nextConfirmedCount,
                  ...(shouldReopen ? { status: 'OPEN', prepStage: 'PENDING' } : {}),
                },
                $pull: {
                  confirmations: matchedConf
                    ? { id: matchedConf.id }
                    : { userId: updated.userId },
                },
              },
              { session: session || undefined }
            );
          }
        }
        if (updated.batchId || updated.deliverySlotId) {
          await releaseOrderFromBatchAtomic({
            orderId: updated.id,
            campusId: updated.campusId,
            deliverySlotId: updated.deliverySlotId,
            batchId: updated.batchId,
            session,
          });
          if (updated.batchId) {
            await rebalanceBatchDeliveryFees({
              batchId: updated.batchId,
              campusId: updated.campusId,
              slotLabel: updated.deliverySlotLabel || 'Delivery Slot',
              baseFee: getCampusCraveDeliveryPricing().regularDeliveryFee,
              session,
            });
          }
        }
        return stripMongoDoc(updated as unknown as Record<string, unknown>) as unknown as Order;
      });

    const out = existing.deliverySlotId
      ? await withEntityLock(`batch:${existing.campusId}:${existing.deliverySlotId}`, doCancel)
      : await doCancel();

    await addNotificationRecord({
      userId: out.userId,
      campusId: out.campusId,
      title: 'Order Cancelled · Simulated Refund Processed',
      message: `₹${out.totalAmount} from ${out.restaurantName} marked SIMULATED_REFUNDED.${out.batchId ? ` Slot & batch capacity released.` : ''}`,
    });
    broadcastRealtimeEvent('order:update', { campusId: out.campusId, orderId });
    if (out.deliverySlotId || out.linkedDropId) {
      broadcastRealtimeEvent('crave:update', {
        campusId: out.campusId,
        slotId: out.deliverySlotId,
        dropId: out.linkedDropId,
      });
    }
    return out;
  }

  const order = localStore.orders.find((o) => o.id === orderId);
  if (!order) throw new ApiError(404, 'Order not found.');
  if (order.userId !== actor.id && actor.role !== 'PLATFORM_ADMIN') {
    throw new ApiError(403, 'You can only cancel your own orders.');
  }
  if (order.status === 'DELIVERED' || order.status === 'CANCELLED') {
    throw new ApiError(400, `Cannot cancel an order that is already ${order.status}.`);
  }
  const applyLocalCancel = async () => {
    order.status = 'CANCELLED';
    order.paymentStatus = 'SIMULATED_REFUNDED';
    if (order.linkedDropId) {
      const drop = localStore.foodDrops.find((d) => d.id === order.linkedDropId);
      if (drop && drop.status !== 'COMPLETED' && drop.status !== 'CANCELLED_REFUNDED') {
        const matchedConf = drop.confirmations.find(
          (c) => c.orderId === order.id || c.userId === order.userId
        );
        if (matchedConf) {
          drop.confirmedCount = Math.max(0, drop.confirmedCount - (matchedConf.quantity || 0));
          drop.confirmations = drop.confirmations.filter((c) => c.id !== matchedConf.id);
        } else {
          drop.confirmations = drop.confirmations.filter((c) => c.userId !== order.userId);
        }
        if (drop.status === 'ACTIVATED' && drop.confirmedCount < drop.minOrders) {
          drop.status = 'OPEN';
          drop.prepStage = 'PENDING';
        }
      }
    }
    if (order.batchId || order.deliverySlotId) {
      await releaseOrderFromBatchAtomic({
        orderId: order.id,
        campusId: order.campusId,
        deliverySlotId: order.deliverySlotId,
        batchId: order.batchId,
      });
      if (order.batchId) {
        await rebalanceBatchDeliveryFees({
          batchId: order.batchId,
          campusId: order.campusId,
          slotLabel: order.deliverySlotLabel || 'Delivery Slot',
          baseFee: getCampusCraveDeliveryPricing().regularDeliveryFee,
        });
      }
    }
  };
  if (order.deliverySlotId || order.batchId) {
    await withEntityLock(`batch:${order.campusId}:${order.deliverySlotId || order.batchId}`, applyLocalCancel);
  } else {
    await applyLocalCancel();
  }
  await addNotificationRecord({
    userId: order.userId,
    campusId: order.campusId,
    title: 'Order Cancelled · Simulated Refund Processed',
    message: `₹${order.totalAmount} from ${order.restaurantName} marked SIMULATED_REFUNDED.`,
  });
  broadcastRealtimeEvent('order:update', { campusId: order.campusId, orderId });
  if (order.deliverySlotId || order.linkedDropId) {
    broadcastRealtimeEvent('crave:update', {
      campusId: order.campusId,
      slotId: order.deliverySlotId,
      dropId: order.linkedDropId,
    });
  }
  return order;
}

// ---------- CAMPUS CRAVE FLAGSHIP WORKFLOW ----------

export async function createCravingAction(
  user: DemoUser,
  input: { dishName: string; category: string; maxBudget: number; preferredTime: string; campusId?: string }
): Promise<Craving> {
  const dishName = input.dishName.trim();
  if (!dishName) throw new ApiError(400, 'Please enter a dish name.');
  const campusId = input.campusId || user.campusId;
  const key = normalizeDishPoolKey(dishName);
  const nowIso = new Date().toISOString();

  const craving: Craving = {
    id: `crv-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    campusId,
    creatorId: user.id,
    creatorName: user.name,
    dishName,
    category: input.category || 'Biryani',
    maxBudget: Math.max(30, Math.round(input.maxBudget || 120)),
    preferredTime: input.preferredTime || 'Tonight 8:30 PM',
    interestedCount: 1,
    participants: [
      { userId: user.id, userName: user.name, quantity: 1, joinedAt: nowIso },
    ],
    status: 'GATHERING',
    createdAt: nowIso,
  };

  if (isMongoConnected()) {
    await CravingModel.create({ ...craving, _id: craving.id, normalizedDishKey: key });
    await DemandPoolModel.findOneAndUpdate(
      { campusId, normalizedDishKey: key },
      {
        $setOnInsert: {
          _id: `pool-${campusId}::${key}`,
          id: `pool-${campusId}::${key}`,
          campusId,
          normalizedDishKey: key,
          dishName,
          category: craving.category,
          avgMaxBudget: craving.maxBudget,
          status: 'GATHERING',
        },
        $inc: { totalInterested: 1 },
        $push: { cravingIds: craving.id },
      },
      { upsert: true }
    );
  } else {
    localStore.cravings.unshift(craving);
  }

  broadcastRealtimeEvent('crave:update', { campusId, cravingId: craving.id });
  return craving;
}

export async function joinCravingAtomicAction(
  user: DemoUser,
  cravingId: string,
  quantity = 1
): Promise<Craving> {
  return withEntityLock(`craving:${cravingId}`, async () => {
    const qty = Math.max(1, Math.min(4, Math.round(quantity)));
    const nowIso = new Date().toISOString();

    if (isMongoConnected()) {
      const existing = await CravingModel.findOne({ id: cravingId }).lean();
      if (!existing) throw new ApiError(404, 'Craving pool not found.');
      if (existing.campusId !== user.campusId && user.role === 'STUDENT') {
        throw new ApiError(403, 'You can only join cravings on your active campus.');
      }
      if (existing.participants.some((p) => p.userId === user.id)) {
        throw new ApiError(409, 'You have already joined this craving pool.');
      }

      const updated = await CravingModel.findOneAndUpdate(
        {
          id: cravingId,
          'participants.userId': { $ne: user.id },
        },
        {
          $inc: { interestedCount: qty },
          $push: {
            participants: {
              userId: user.id,
              userName: user.name,
              quantity: qty,
              joinedAt: nowIso,
            },
          },
        },
        { new: true }
      ).lean();

      if (!updated) throw new ApiError(409, 'You have already joined this craving pool.');
      await DemandPoolModel.updateOne(
        { campusId: existing.campusId, normalizedDishKey: existing.normalizedDishKey },
        { $inc: { totalInterested: qty } }
      );
      const out = stripMongoDoc(updated as unknown as Record<string, unknown>) as unknown as Craving;
      broadcastRealtimeEvent('crave:update', { campusId: out.campusId, cravingId });
      return out;
    }

    const craving = localStore.cravings.find((c) => c.id === cravingId);
    if (!craving) throw new ApiError(404, 'Craving pool not found.');
    if (craving.campusId !== user.campusId && user.role === 'STUDENT') {
      throw new ApiError(403, 'You can only join cravings on your active campus.');
    }
    if (craving.participants.some((p) => p.userId === user.id)) {
      throw new ApiError(409, 'You have already joined this craving pool.');
    }
    craving.participants.push({ userId: user.id, userName: user.name, quantity: qty, joinedAt: nowIso });
    craving.interestedCount += qty;
    broadcastRealtimeEvent('crave:update', { campusId: craving.campusId, cravingId });
    return craving;
  });
}

export async function createFoodDropAction(
  actor: DemoUser,
  input: {
    campusId: string;
    cravingId?: string;
    restaurantId: string;
    dishName: string;
    description: string;
    offerPrice: number;
    originalPrice: number;
    minOrders: number;
    maxQuantity?: number;
    fulfilmentType: 'SHARED_PICKUP' | 'HOSTEL_DROP';
    pickupPoint: string;
    durationMinutes: number;
  }
): Promise<FoodDrop> {
  if (!input.dishName?.trim()) throw new ApiError(400, 'Please enter a Food Drop dish title.');
  if (actor.role === 'RESTAURANT_PARTNER' && actor.restaurantId && actor.restaurantId !== input.restaurantId) {
    throw new ApiError(403, 'You can only publish Food Drops for your own kitchen.');
  }

  const restaurants = isMongoConnected()
    ? ((await RestaurantModel.find({ id: input.restaurantId }).lean()) as unknown as Restaurant[])
    : localStore.restaurants;
  const rest = restaurants.find((r) => r.id === input.restaurantId);
  if (!rest) throw new ApiError(404, 'Selected restaurant partner not found.');

  const drop: FoodDrop = {
    id: `drop-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    campusId: input.campusId || actor.campusId,
    cravingId: input.cravingId || undefined,
    restaurantId: rest.id,
    restaurantName: rest.name,
    dishName: input.dishName.trim(),
    description: input.description?.trim() || 'Campus Crave exclusive group offer.',
    offerPrice: Math.max(20, Math.round(input.offerPrice)),
    originalPrice: Math.max(Math.round(input.offerPrice) + 10, Math.round(input.originalPrice)),
    minOrders: Math.max(2, Math.round(input.minOrders || 2)),
    maxQuantity: Math.max(input.minOrders || 2, Math.round(input.maxQuantity || 60)),
    confirmedCount: 0,
    confirmations: [],
    fulfilmentType: input.fulfilmentType || 'SHARED_PICKUP',
    pickupPoint: input.pickupPoint?.trim() || 'Main Hostel Pickup Point',
    prepStage: 'PENDING',
    expiresAt: new Date(Date.now() + Math.max(10, input.durationMinutes || 90) * 60_000).toISOString(),
    status: 'OPEN',
    createdAt: new Date().toISOString(),
  };

  if (isMongoConnected()) {
    await FoodDropModel.create({ ...drop, _id: drop.id });
    if (drop.cravingId) {
      await CravingModel.updateOne(
        { id: drop.cravingId },
        { $set: { status: 'OFFER_LIVE', linkedDropId: drop.id } }
      );
      await DemandPoolModel.updateMany(
        { cravingIds: drop.cravingId },
        { $set: { status: 'OFFER_LIVE', linkedDropId: drop.id } }
      );
    }
  } else {
    localStore.foodDrops.unshift(drop);
    if (drop.cravingId) {
      const c = localStore.cravings.find((x) => x.id === drop.cravingId);
      if (c) {
        c.status = 'OFFER_LIVE';
        c.linkedDropId = drop.id;
      }
    }
  }

  await addNotificationRecord({
    userId: 'ALL',
    campusId: drop.campusId,
    title: `New Food Drop: ${drop.dishName} at ₹${drop.offerPrice}`,
    message: `${drop.restaurantName} launched a group offer (${drop.minOrders} confirmations needed) · ${drop.pickupPoint}.`,
  });

  broadcastRealtimeEvent('crave:update', { campusId: drop.campusId, dropId: drop.id });
  return drop;
}

export async function confirmFoodDropAtomicAction(
  user: DemoUser,
  dropId: string,
  quantity = 1,
  deliverySlotId?: string
): Promise<{ drop: FoodDrop; justActivated: boolean; order: Order }> {
  return withEntityLock(`drop:${dropId}`, async () => {
    const qty = Math.max(1, Math.min(4, Math.round(quantity)));
    const nowIso = new Date().toISOString();
    const pricing = getCampusCraveDeliveryPricing();

    if (isMongoConnected()) {
      const preCheck = await FoodDropModel.findOne({ id: dropId }).lean();
      if (!preCheck) throw new ApiError(404, 'Food Drop offer not found.');

      const batchKey = deliverySlotId?.trim()
        ? `batch:${preCheck.campusId}:${deliverySlotId.trim()}`
        : `batch:${preCheck.campusId}:auto`;

      const result = await withEntityLock(batchKey, () =>
        runInMongoTransaction(async (session) => {
          const existing = await FoodDropModel.findOne({ id: dropId })
            .session(session || null)
            .lean();
          if (!existing) throw new ApiError(404, 'Food Drop offer not found.');
          if (existing.campusId !== user.campusId && user.role === 'STUDENT') {
            throw new ApiError(403, 'You can only confirm offers for your active campus.');
          }
          if (existing.status === 'COMPLETED' || existing.status === 'CANCELLED_REFUNDED') {
            throw new ApiError(400, `Food Drop is already closed (${existing.status}).`);
          }
          if (new Date(existing.expiresAt) <= new Date()) {
            throw new ApiError(400, 'This Food Drop offer has expired.');
          }
          if (existing.confirmations.some((c) => c.userId === user.id)) {
            throw new ApiError(409, 'You have already confirmed a slot in this Food Drop.');
          }
          const maxCap = existing.maxQuantity || 100;
          if (existing.confirmedCount + qty > maxCap) {
            throw new ApiError(400, `Only ${Math.max(0, maxCap - existing.confirmedCount)} slots remaining.`);
          }

          const resolvedSlot = deliverySlotId?.trim()
            ? await resolveValidDeliverySlot(existing.campusId, deliverySlotId.trim(), session)
            : await pickFirstAvailableSlotIfPresent(existing.campusId, session);
          const campusName = await resolveCampusName(existing.campusId, session);

          const isCoordinatedDelivery = Boolean(resolvedSlot || existing.fulfilmentType === 'HOSTEL_DROP');
          const regularDeliveryFee = pricing.regularDeliveryFee;
          const deliveryFee = regularDeliveryFee;
          const deliverySavings = 0;
          const itemSubtotal = existing.offerPrice * qty;
          const totalAmount = itemSubtotal + deliveryFee;

          const willActivate = existing.confirmedCount + qty >= existing.minOrders;
          const wasOpen = existing.status === 'OPEN';
          const nextStatus = willActivate ? 'ACTIVATED' : existing.status;

          const orderId = `ord-drop-${Date.now()}-${user.id.slice(-4)}`;
          const batchResult = resolvedSlot
            ? await assignOrderToBatchAtomic({
                orderId,
                campusId: existing.campusId,
                slot: resolvedSlot,
                session,
              })
            : null;

          const updated = await FoodDropModel.findOneAndUpdate(
            {
              id: dropId,
              status: { $in: ['OPEN', 'ACTIVATED'] },
              'confirmations.userId': { $ne: user.id },
              $expr: { $lte: [{ $add: ['$confirmedCount', qty] }, maxCap] },
            },
            {
              $inc: { confirmedCount: qty },
              $set: {
                status: nextStatus,
                ...(wasOpen && willActivate ? { prepStage: 'PREPARING' } : {}),
              },
              $push: {
                confirmations: {
                  id: `conf-${Date.now()}`,
                  userId: user.id,
                  userName: user.name,
                  quantity: qty,
                  totalAmount,
                  paymentStatus: willActivate ? 'SIMULATED_CAPTURED' : 'SIMULATED_HELD',
                  confirmedAt: nowIso,
                  deliverySlotId: resolvedSlot?.id,
                  deliverySlotLabel: resolvedSlot?.label,
                  batchId: batchResult?.batch.id,
                  orderId,
                },
              },
            },
            { new: true, session: session || undefined }
          ).lean();

          if (!updated) {
            throw new ApiError(409, 'Could not confirm slot (already confirmed, full, or closed).');
          }

          const justActivated = wasOpen && updated.status === 'ACTIVATED';
          if (justActivated) {
            await FoodDropModel.updateOne(
              { id: dropId },
              { $set: { 'confirmations.$[].paymentStatus': 'SIMULATED_CAPTURED' } },
              { session: session || undefined }
            );
            await PaymentModel.updateMany(
              { referenceId: dropId },
              { $set: { status: 'SIMULATED_CAPTURED' } },
              { session: session || undefined }
            );
          }

          await PaymentModel.create(
            [
              {
                _id: `pay-drop-${dropId}-${user.id}`,
                id: `pay-drop-${dropId}-${user.id}`,
                referenceType: 'FOOD_DROP',
                referenceId: dropId,
                userId: user.id,
                campusId: existing.campusId,
                amount: totalAmount,
                paymentMethod: 'STUDENT_WALLET',
                status: updated.status === 'ACTIVATED' ? 'SIMULATED_CAPTURED' : 'SIMULATED_HELD',
                createdAt: nowIso,
              },
            ],
            { session: session || undefined }
          );

          const discount = Math.max(0, (existing.originalPrice - existing.offerPrice) * qty);
          const createdOrder: Order = {
            id: orderId,
            userId: user.id,
            userName: user.name,
            campusId: existing.campusId,
            campusName,
            restaurantId: existing.restaurantId,
            restaurantName: existing.restaurantName,
            items: [
              {
                menuItemId: dropId,
                name: existing.dishName,
                price: existing.offerPrice,
                quantity: qty,
                isVeg: true,
                category: 'Campus Crave Drop',
              },
            ],
            subtotal: existing.originalPrice * qty,
            discount,
            regularDeliveryFee,
            deliveryFee,
            deliverySavings,
            deliverySplitCount: 1,
            totalAmount,
            fulfilmentType: existing.fulfilmentType === 'HOSTEL_DROP' ? 'DELIVERY' : 'PICKUP',
            deliveryAddress: existing.pickupPoint,
            deliverySlotId: resolvedSlot?.id,
            deliverySlotLabel: resolvedSlot?.label,
            estimatedDeliveryWindow: resolvedSlot?.label,
            batchId: batchResult?.batch.id,
            batchNumber: batchResult?.batch.batchNumber,
            batchOrderCount: batchResult?.batchOrderCount,
            batchMaxCapacity: batchResult?.batch.maxCapacity,
            campusCraveCoordinated: isCoordinatedDelivery,
            paymentMethod: 'STUDENT_WALLET',
            paymentStatus: updated.status === 'ACTIVATED' ? 'SIMULATED_PAID' : 'SIMULATED_HELD',
            linkedDropId: dropId,
            status: updated.status === 'ACTIVATED' ? 'PREPARING' : 'PLACED',
            isSimulatedDemo: true,
            createdAt: nowIso,
            dayLabel: new Date().toLocaleDateString('en-IN', { weekday: 'short' }),
          };

          await OrderModel.create([{ ...createdOrder, _id: orderId }], {
            session: session || undefined,
          });

          const splitNotifications: PendingSplitNotification[] = [];
          let finalOrder = createdOrder;
          if (batchResult?.batch.id && resolvedSlot) {
            const rebalanced = await rebalanceBatchDeliveryFees({
              batchId: batchResult.batch.id,
              campusId: existing.campusId,
              slotLabel: resolvedSlot.label,
              baseFee: pricing.regularDeliveryFee,
              newlyJoinedUserId: user.id,
              session,
            });
            splitNotifications.push(...rebalanced.notifications);
            finalOrder = rebalanced.updatedOrdersById.get(orderId) || createdOrder;
          }

          if (justActivated) {
            await OrderModel.updateMany(
              { linkedDropId: dropId },
              { $set: { status: 'PREPARING', paymentStatus: 'SIMULATED_PAID' } },
              { session: session || undefined }
            );
          }

          await UserModel.updateOne(
            { id: user.id },
            { $inc: { rewardPoints: 35 } },
            { session: session || undefined }
          );
          const finalDoc = await FoodDropModel.findOne({ id: dropId })
            .session(session || null)
            .lean();
          const out = stripMongoDoc(finalDoc as unknown as Record<string, unknown>) as unknown as FoodDrop;
          return { drop: out, justActivated, campusId: existing.campusId, existing, order: finalOrder, splitNotifications };
        })
      );

      for (const sn of result.splitNotifications) {
        await addNotificationRecord(sn);
      }
      if (result.justActivated) {
        await addNotificationRecord({
          userId: 'ALL',
          campusId: result.campusId,
          title: `DEAL ACTIVATED: ${result.existing.dishName}!`,
          message: `Minimum ${result.existing.minOrders} confirmed orders reached. ${result.existing.restaurantName} is now preparing the batch!`,
        });
      }
      broadcastRealtimeEvent('crave:update', { campusId: result.drop.campusId, dropId });
      return { drop: result.drop, justActivated: result.justActivated, order: result.order };
    }

    // Persistent Local Demo atomic path (serialized by withEntityLock)
    const drop = localStore.foodDrops.find((d) => d.id === dropId);
    if (!drop) throw new ApiError(404, 'Food Drop offer not found.');
    if (drop.campusId !== user.campusId && user.role === 'STUDENT') {
      throw new ApiError(403, 'You can only confirm offers for your active campus.');
    }
    if (drop.status === 'COMPLETED' || drop.status === 'CANCELLED_REFUNDED') {
      throw new ApiError(400, `Food Drop is already ${drop.status}.`);
    }
    if (new Date(drop.expiresAt) <= new Date()) {
      throw new ApiError(400, 'This Food Drop offer has expired.');
    }
    if (drop.confirmations.some((c) => c.userId === user.id)) {
      throw new ApiError(409, 'You have already confirmed this Food Drop.');
    }
    const maxCap = drop.maxQuantity || 100;
    if (drop.confirmedCount + qty > maxCap) {
      throw new ApiError(400, 'Food Drop max batch capacity reached.');
    }

    const resolvedSlot = deliverySlotId?.trim()
      ? await resolveValidDeliverySlot(drop.campusId, deliverySlotId.trim())
      : await pickFirstAvailableSlotIfPresent(drop.campusId);
    const campusName = await resolveCampusName(drop.campusId);

    const isCoordinatedDelivery = Boolean(resolvedSlot || drop.fulfilmentType === 'HOSTEL_DROP');
    const regularDeliveryFee = pricing.regularDeliveryFee;
    const deliveryFee = regularDeliveryFee;
    const deliverySavings = 0;
    const itemSubtotal = drop.offerPrice * qty;
    const totalAmount = itemSubtotal + deliveryFee;

    const orderId = `ord-drop-${Date.now()}-${user.id.slice(-4)}`;
    const batchResult = resolvedSlot
      ? await assignOrderToBatchAtomic({
          orderId,
          campusId: drop.campusId,
          slot: resolvedSlot,
        })
      : null;

    drop.confirmedCount += qty;
    const wasOpen = drop.status === 'OPEN';
    const justActivated = wasOpen && drop.confirmedCount >= drop.minOrders;
    if (justActivated) {
      drop.status = 'ACTIVATED';
      drop.prepStage = 'PREPARING';
      drop.confirmations = drop.confirmations.map((c) => ({
        ...c,
        paymentStatus: 'SIMULATED_CAPTURED',
      }));
    }
    drop.confirmations.push({
      id: `conf-${Date.now()}`,
      userId: user.id,
      userName: user.name,
      quantity: qty,
      totalAmount,
      paymentStatus: drop.status === 'ACTIVATED' ? 'SIMULATED_CAPTURED' : 'SIMULATED_HELD',
      confirmedAt: nowIso,
      deliverySlotId: resolvedSlot?.id,
      deliverySlotLabel: resolvedSlot?.label,
      batchId: batchResult?.batch.id,
      orderId,
    });

    const discount = Math.max(0, (drop.originalPrice - drop.offerPrice) * qty);
    const createdOrder: Order = {
      id: orderId,
      userId: user.id,
      userName: user.name,
      campusId: drop.campusId,
      campusName,
      restaurantId: drop.restaurantId,
      restaurantName: drop.restaurantName,
      items: [
        {
          menuItemId: drop.id,
          name: drop.dishName,
          price: drop.offerPrice,
          quantity: qty,
          isVeg: true,
          category: 'Campus Crave Drop',
        },
      ],
      subtotal: drop.originalPrice * qty,
      discount,
      regularDeliveryFee,
      deliveryFee,
      deliverySavings,
      deliverySplitCount: 1,
      totalAmount,
      fulfilmentType: drop.fulfilmentType === 'HOSTEL_DROP' ? 'DELIVERY' : 'PICKUP',
      deliveryAddress: drop.pickupPoint,
      deliverySlotId: resolvedSlot?.id,
      deliverySlotLabel: resolvedSlot?.label,
      estimatedDeliveryWindow: resolvedSlot?.label,
      batchId: batchResult?.batch.id,
      batchNumber: batchResult?.batch.batchNumber,
      batchOrderCount: batchResult?.batchOrderCount,
      batchMaxCapacity: batchResult?.batch.maxCapacity,
      campusCraveCoordinated: isCoordinatedDelivery,
      paymentMethod: 'STUDENT_WALLET',
      paymentStatus: drop.status === 'ACTIVATED' ? 'SIMULATED_PAID' : 'SIMULATED_HELD',
      linkedDropId: drop.id,
      status: drop.status === 'ACTIVATED' ? 'PREPARING' : 'PLACED',
      isSimulatedDemo: true,
      createdAt: nowIso,
      dayLabel: new Date().toLocaleDateString('en-IN', { weekday: 'short' }),
    };
    localStore.orders.unshift(createdOrder);

    let finalOrder = createdOrder;
    if (batchResult?.batch.id && resolvedSlot) {
      const rebalanced = await rebalanceBatchDeliveryFees({
        batchId: batchResult.batch.id,
        campusId: drop.campusId,
        slotLabel: resolvedSlot.label,
        baseFee: pricing.regularDeliveryFee,
        newlyJoinedUserId: user.id,
      });
      for (const sn of rebalanced.notifications) {
        await addNotificationRecord(sn);
      }
      finalOrder = rebalanced.updatedOrdersById.get(orderId) || createdOrder;
    }

    if (justActivated) {
      for (const o of localStore.orders) {
        if (o.linkedDropId === drop.id && o.status === 'PLACED') {
          o.status = 'PREPARING';
          o.paymentStatus = 'SIMULATED_PAID';
        }
      }
      await addNotificationRecord({
        userId: 'ALL',
        campusId: drop.campusId,
        title: `DEAL ACTIVATED: ${drop.dishName}!`,
        message: `Minimum ${drop.minOrders} confirmed orders reached. ${drop.restaurantName} is preparing the batch!`,
      });
    }
    const u = localStore.users.find((x) => x.id === user.id);
    if (u) u.rewardPoints += 35;

    broadcastRealtimeEvent('crave:update', { campusId: drop.campusId, dropId });
    return { drop, justActivated, order: finalOrder };
  });
}

export async function expireFoodDropAtomicAction(dropId: string): Promise<FoodDrop> {
  return withEntityLock(`drop:${dropId}`, async () => {
    if (isMongoConnected()) {
      const out = await runInMongoTransaction(async (session) => {
        const existing = await FoodDropModel.findOne({ id: dropId })
          .session(session || null)
          .lean();
        if (!existing) throw new ApiError(404, 'Food Drop not found.');
        if (existing.status !== 'OPEN') {
          throw new ApiError(400, `Only OPEN Food Drops can expire without reaching threshold.`);
        }

        const linkedOrders = await OrderModel.find({
          linkedDropId: dropId,
          status: { $ne: 'CANCELLED' },
        })
          .session(session || null)
          .lean();

        const updated = await FoodDropModel.findOneAndUpdate(
          { id: dropId, status: 'OPEN' },
          {
            $set: {
              status: 'CANCELLED_REFUNDED',
              'confirmations.$[].paymentStatus': 'SIMULATED_REFUNDED',
            },
          },
          { new: true, session: session || undefined }
        ).lean();
        if (!updated) throw new ApiError(409, 'Food Drop state already transitioned.');

        await Promise.all([
          PaymentModel.updateMany(
            { referenceId: dropId },
            { $set: { status: 'SIMULATED_REFUNDED' } },
            { session: session || undefined }
          ),
          OrderModel.updateMany(
            { linkedDropId: dropId },
            { $set: { status: 'CANCELLED', paymentStatus: 'SIMULATED_REFUNDED' } },
            { session: session || undefined }
          ),
        ]);

        for (const o of linkedOrders) {
          if (o.batchId || o.deliverySlotId) {
            await releaseOrderFromBatchAtomic({
              orderId: o.id,
              campusId: o.campusId,
              deliverySlotId: o.deliverySlotId,
              batchId: o.batchId,
              session,
            });
          }
        }
        return stripMongoDoc(updated as unknown as Record<string, unknown>) as unknown as FoodDrop;
      });
      await addNotificationRecord({
        userId: 'ALL',
        campusId: out.campusId,
        title: `Food Drop Expired: ${out.dishName}`,
        message: `Minimum ${out.minOrders} confirmations not met before deadline. All holds marked SIMULATED_REFUNDED.`,
      });
      broadcastRealtimeEvent('crave:update', { campusId: out.campusId, dropId });
      return out;
    }

    const drop = localStore.foodDrops.find((d) => d.id === dropId);
    if (!drop) throw new ApiError(404, 'Food Drop not found.');
    if (drop.status !== 'OPEN') {
      throw new ApiError(400, 'Only OPEN Food Drops can expire.');
    }
    drop.status = 'CANCELLED_REFUNDED';
    drop.confirmations = drop.confirmations.map((c) => ({ ...c, paymentStatus: 'SIMULATED_REFUNDED' }));
    for (const o of localStore.orders) {
      if (o.linkedDropId === dropId) {
        if (o.status !== 'CANCELLED' && (o.batchId || o.deliverySlotId)) {
          await releaseOrderFromBatchAtomic({
            orderId: o.id,
            campusId: o.campusId,
            deliverySlotId: o.deliverySlotId,
            batchId: o.batchId,
          });
        }
        o.status = 'CANCELLED';
        o.paymentStatus = 'SIMULATED_REFUNDED';
      }
    }
    await addNotificationRecord({
      userId: 'ALL',
      campusId: drop.campusId,
      title: `Food Drop Expired: ${drop.dishName}`,
      message: `Threshold not met. All holds marked SIMULATED_REFUNDED.`,
    });
    broadcastRealtimeEvent('crave:update', { campusId: drop.campusId, dropId });
    return drop;
  });
}

export async function advanceDropStageAction(
  actor: DemoUser,
  dropId: string,
  stage: NonNullable<FoodDrop['prepStage']>
): Promise<FoodDrop> {
  if (isMongoConnected()) {
    const existing = await FoodDropModel.findOne({ id: dropId }).lean();
    if (!existing) throw new ApiError(404, 'Food Drop not found.');
    if (actor.role === 'RESTAURANT_PARTNER' && actor.restaurantId !== existing.restaurantId) {
      throw new ApiError(403, 'You can only update your own kitchen Food Drops.');
    }
    const nextDropStatus = stage === 'COMPLETED' ? 'COMPLETED' : existing.status;
    const updated = await FoodDropModel.findOneAndUpdate(
      { id: dropId },
      { $set: { prepStage: stage, status: nextDropStatus } },
      { new: true }
    ).lean();

    const mappedOrderStatus: Order['status'] =
      stage === 'COMPLETED'
        ? 'DELIVERED'
        : stage === 'READY_FOR_PICKUP'
        ? 'READY_FOR_PICKUP'
        : 'PREPARING';
    await OrderModel.updateMany(
      { linkedDropId: dropId, status: { $ne: 'CANCELLED' } },
      { $set: { status: mappedOrderStatus } }
    );
    if (stage === 'COMPLETED' && existing.cravingId) {
      await CravingModel.updateOne({ id: existing.cravingId }, { $set: { status: 'FULFILLED' } });
    }
    const out = stripMongoDoc(updated as unknown as Record<string, unknown>) as unknown as FoodDrop;
    await addNotificationRecord({
      userId: 'ALL',
      campusId: out.campusId,
      title: `Batch ${stage.replace(/_/g, ' ')}: ${out.dishName}`,
      message: `${out.restaurantName} updated batch status to ${stage.replace(/_/g, ' ')} at ${out.pickupPoint}.`,
    });
    broadcastRealtimeEvent('crave:update', { campusId: out.campusId, dropId });
    return out;
  }

  const drop = localStore.foodDrops.find((d) => d.id === dropId);
  if (!drop) throw new ApiError(404, 'Food Drop not found.');
  if (actor.role === 'RESTAURANT_PARTNER' && actor.restaurantId !== drop.restaurantId) {
    throw new ApiError(403, 'You can only update your own kitchen Food Drops.');
  }
  drop.prepStage = stage;
  if (stage === 'COMPLETED') {
    drop.status = 'COMPLETED';
    if (drop.cravingId) {
      const c = localStore.cravings.find((x) => x.id === drop.cravingId);
      if (c) c.status = 'FULFILLED';
    }
  }
  const mappedOrderStatus: Order['status'] =
    stage === 'COMPLETED'
      ? 'DELIVERED'
      : stage === 'READY_FOR_PICKUP'
      ? 'READY_FOR_PICKUP'
      : 'PREPARING';
  for (const o of localStore.orders) {
    if (o.linkedDropId === dropId && o.status !== 'CANCELLED') {
      o.status = mappedOrderStatus;
    }
  }
  await addNotificationRecord({
    userId: 'ALL',
    campusId: drop.campusId,
    title: `Batch ${stage.replace(/_/g, ' ')}: ${drop.dishName}`,
    message: `${drop.restaurantName} updated batch status to ${stage.replace(/_/g, ' ')} at ${drop.pickupPoint}.`,
  });
  broadcastRealtimeEvent('crave:update', { campusId: drop.campusId, dropId });
  return drop;
}

// ---------- COUPONS, REWARDS, COMMUNITY, BUDGET, PARTNER, ADMIN ----------

export async function createCouponAction(input: Omit<Coupon, 'id' | 'usedCount'>): Promise<Coupon> {
  const code = input.code.trim().toUpperCase();
  if (!code) throw new ApiError(400, 'Coupon code is required.');
  const coupon: Coupon = {
    ...input,
    id: `cpn-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    code,
    usedCount: 0,
  };
  if (isMongoConnected()) {
    const dup = await CouponModel.findOne({ code }).lean();
    if (dup) throw new ApiError(409, `Coupon code ${code} already exists.`);
    await CouponModel.create({ ...coupon, _id: coupon.id });
  } else {
    if (localStore.coupons.some((c) => c.code.toUpperCase() === code)) {
      throw new ApiError(409, `Coupon code ${code} already exists.`);
    }
    localStore.coupons.unshift(coupon);
  }
  broadcastRealtimeEvent('ecosystem:update', { reason: 'coupon_created' });
  return coupon;
}

export async function redeemRewardPointsAtomicAction(
  user: DemoUser,
  pointsCost: number,
  rewardTitle: string,
  discountValue?: number,
  minOrderAmount?: number
): Promise<{ coupon: Coupon; remainingPoints: number }> {
  return withEntityLock(`user-pts:${user.id}`, async () => {
    const cost = Math.max(10, Math.round(pointsCost));
    const resolvedDiscount = Math.max(10, Math.round(discountValue || (cost >= 200 ? 60 : 30)));
    const resolvedMin = Math.max(0, Math.round(minOrderAmount ?? 99));
    const code = `REWARD${resolvedDiscount}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const rewardCoupon: Coupon = {
      id: `cpn-rew-${Date.now()}`,
      code,
      title: rewardTitle,
      description: 'Redeemed via Student Pass reward points (single use)',
      discountType: 'FLAT',
      discountValue: resolvedDiscount,
      minOrderAmount: resolvedMin,
      maxDiscount: resolvedDiscount,
      redemptionLimit: 1,
      usedCount: 0,
      eligibleRestaurantIds: [],
      expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
      studentPassOnly: false,
    };

    if (isMongoConnected()) {
      return runInMongoTransaction(async (session) => {
        const updatedUser = await UserModel.findOneAndUpdate(
          { id: user.id, rewardPoints: { $gte: cost } },
          { $inc: { rewardPoints: -cost } },
          { new: true, session: session || undefined }
        ).lean();
        if (!updatedUser) {
          throw new ApiError(400, `Insufficient reward points (need ${cost} pts).`);
        }
        await CouponModel.create([{ ...rewardCoupon, _id: rewardCoupon.id }], {
          session: session || undefined,
        });
        await RewardLedgerModel.create(
          [
            {
              _id: `rew-${Date.now()}`,
              id: `rew-${Date.now()}`,
              userId: user.id,
              delta: -cost,
              type: 'REDEEMED',
              reason: `Redeemed "${rewardTitle}" (${code})`,
              createdAt: new Date().toISOString(),
            },
          ],
          { session: session || undefined }
        );
        return { coupon: rewardCoupon, remainingPoints: updatedUser.rewardPoints };
      });
    }

    const localUser = localStore.users.find((u) => u.id === user.id);
    if (!localUser || localUser.rewardPoints < cost) {
      throw new ApiError(400, `Insufficient reward points (need ${cost} pts).`);
    }
    localUser.rewardPoints -= cost;
    localStore.coupons.unshift(rewardCoupon);
    return { coupon: rewardCoupon, remainingPoints: localUser.rewardPoints };
  });
}

export async function referFriendBonusAction(user: DemoUser): Promise<number> {
  if (isMongoConnected()) {
    const updated = await UserModel.findOneAndUpdate(
      { id: user.id },
      { $inc: { rewardPoints: 100 } },
      { new: true }
    ).lean();
    await RewardLedgerModel.create({
      _id: `rew-${Date.now()}`,
      id: `rew-${Date.now()}`,
      userId: user.id,
      delta: 100,
      type: 'REFERRAL',
      reason: 'Friend referral invite bonus',
      createdAt: new Date().toISOString(),
    });
    return updated?.rewardPoints ?? user.rewardPoints + 100;
  }
  const u = localStore.users.find((x) => x.id === user.id);
  if (u) u.rewardPoints += 100;
  return u?.rewardPoints ?? user.rewardPoints + 100;
}

export async function createCommunityPostAction(
  user: DemoUser,
  input: Omit<CommunityPost, 'id' | 'authorId' | 'authorName' | 'createdAt' | 'memberCount' | 'joinedUserIds'>
): Promise<CommunityPost> {
  if (!input.title?.trim() || !input.body?.trim()) {
    throw new ApiError(400, 'Please enter both title and description.');
  }
  const post: CommunityPost = {
    ...input,
    id: `post-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    campusId: input.campusId || user.campusId,
    authorId: user.id,
    authorName: user.name,
    memberCount: 1,
    joinedUserIds: [user.id],
    likes: [],
    comments: [],
    reported: false,
    groupCartItems: [],
    groupOrderCompleted: false,
    createdAt: new Date().toISOString(),
  };
  if (isMongoConnected()) {
    await CommunityPostModel.create({ ...post, _id: post.id });
  } else {
    localStore.communityPosts.unshift(post);
  }
  broadcastRealtimeEvent('community:update', { campusId: post.campusId });
  return post;
}

export async function joinCommunityPostAction(user: DemoUser, postId: string): Promise<CommunityPost> {
  return withEntityLock(`post:${postId}`, async () => {
    if (isMongoConnected()) {
      const existingCheck = await CommunityPostModel.findOne({ id: postId }).lean();
      if (!existingCheck) throw new ApiError(404, 'Community post not found.');
      if (existingCheck.campusId !== user.campusId && user.role === 'STUDENT') {
        throw new ApiError(403, 'You can only join community groups on your active campus.');
      }
      const updated = await CommunityPostModel.findOneAndUpdate(
        { id: postId, joinedUserIds: { $ne: user.id } },
        { $inc: { memberCount: 1 }, $push: { joinedUserIds: user.id } },
        { new: true }
      ).lean();
      if (!updated) {
        throw new ApiError(409, 'You have already joined this group or event.');
      }
      const out = stripMongoDoc(updated as unknown as Record<string, unknown>) as unknown as CommunityPost;
      broadcastRealtimeEvent('community:update', { campusId: out.campusId });
      return out;
    }
    const p = localStore.communityPosts.find((x) => x.id === postId);
    if (!p) throw new ApiError(404, 'Post not found.');
    if (p.campusId !== user.campusId && user.role === 'STUDENT') {
      throw new ApiError(403, 'You can only join community groups on your active campus.');
    }
    const joined = p.joinedUserIds || [];
    if (joined.includes(user.id)) throw new ApiError(409, 'Already joined this group.');
    p.joinedUserIds = [...joined, user.id];
    p.memberCount = (p.memberCount || 1) + 1;
    broadcastRealtimeEvent('community:update', { campusId: p.campusId });
    return p;
  });
}

export async function deleteCommunityPostAction(user: DemoUser, postId: string): Promise<void> {
  if (isMongoConnected()) {
    const existing = await CommunityPostModel.findOne({ id: postId }).lean();
    if (!existing) throw new ApiError(404, 'Post not found.');
    if (
      existing.authorId !== user.id &&
      user.role !== 'CAMPUS_ADMIN' &&
      user.role !== 'PLATFORM_ADMIN'
    ) {
      throw new ApiError(403, 'You can only delete your own community posts.');
    }
    await CommunityPostModel.deleteOne({ id: postId });
    broadcastRealtimeEvent('community:update', { campusId: existing.campusId });
    return;
  }
  const existing = localStore.communityPosts.find((x) => x.id === postId);
  if (!existing) throw new ApiError(404, 'Post not found.');
  if (
    existing.authorId !== user.id &&
    user.role !== 'CAMPUS_ADMIN' &&
    user.role !== 'PLATFORM_ADMIN'
  ) {
    throw new ApiError(403, 'You can only delete your own posts.');
  }
  localStore.communityPosts = localStore.communityPosts.filter((x) => x.id !== postId);
  broadcastRealtimeEvent('community:update', { campusId: existing.campusId });
}

export async function createCommunityPollAction(
  user: DemoUser,
  question: string,
  options: string[],
  campusId?: string
): Promise<CommunityPoll> {
  const cleanOpts = options.map((o) => o.trim()).filter(Boolean);
  if (!question.trim() || cleanOpts.length < 2) {
    throw new ApiError(400, 'Please provide a question and at least 2 options.');
  }
  const poll: CommunityPoll = {
    id: `poll-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    campusId: campusId || user.campusId,
    question: question.trim(),
    options: cleanOpts.map((label, idx) => ({
      id: `opt-${idx}-${Date.now()}`,
      label,
      votes: 0,
    })),
    votedUserIds: [],
    totalVotes: 0,
    createdAt: new Date().toISOString(),
  };
  if (isMongoConnected()) {
    await CommunityPollModel.create({ ...poll, _id: poll.id });
  } else {
    localStore.communityPolls.unshift(poll);
  }
  broadcastRealtimeEvent('community:update', { campusId: poll.campusId });
  return poll;
}

export async function voteCommunityPollAction(
  user: DemoUser,
  pollId: string,
  optionId: string
): Promise<CommunityPoll> {
  return withEntityLock(`poll:${pollId}`, async () => {
    if (isMongoConnected()) {
      const existingCheck = await CommunityPollModel.findOne({ id: pollId }).lean();
      if (!existingCheck) throw new ApiError(404, 'Poll not found.');
      if (existingCheck.campusId !== user.campusId && user.role === 'STUDENT') {
        throw new ApiError(403, 'You can only vote in polls on your active campus.');
      }
      const updated = await CommunityPollModel.findOneAndUpdate(
        { id: pollId, votedUserIds: { $ne: user.id }, 'options.id': optionId },
        {
          $inc: { totalVotes: 1, 'options.$.votes': 1 },
          $push: { votedUserIds: user.id },
        },
        { new: true }
      ).lean();
      if (!updated) {
        throw new ApiError(409, 'You have already voted in this poll.');
      }
      const out = stripMongoDoc(updated as unknown as Record<string, unknown>) as unknown as CommunityPoll;
      broadcastRealtimeEvent('community:update', { campusId: out.campusId });
      return out;
    }
    const poll = localStore.communityPolls.find((p) => p.id === pollId);
    if (!poll) throw new ApiError(404, 'Poll not found.');
    if (poll.campusId !== user.campusId && user.role === 'STUDENT') {
      throw new ApiError(403, 'You can only vote in polls on your active campus.');
    }
    if (poll.votedUserIds.includes(user.id)) {
      throw new ApiError(409, 'You have already voted in this poll.');
    }
    poll.votedUserIds.push(user.id);
    poll.totalVotes += 1;
    poll.options = poll.options.map((o) => (o.id === optionId ? { ...o, votes: o.votes + 1 } : o));
    broadcastRealtimeEvent('community:update', { campusId: poll.campusId });
    return poll;
  });
}

export async function createBudgetExpenseAction(
  user: DemoUser,
  input: { title: string; amount: number; category: string }
): Promise<BudgetExpense> {
  if (!input.title?.trim() || !input.amount || input.amount <= 0) {
    throw new ApiError(400, 'Please enter a valid expense title and positive amount.');
  }
  const exp: BudgetExpense = {
    id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    userId: user.id,
    title: input.title.trim(),
    amount: Math.round(input.amount),
    category: input.category || 'Snacks & Tea',
    createdAt: new Date().toISOString(),
    dayLabel: new Date().toLocaleDateString('en-IN', { weekday: 'short' }),
  };
  if (isMongoConnected()) {
    await BudgetExpenseModel.create({ ...exp, _id: exp.id });
  } else {
    localStore.manualExpenses = [exp, ...(localStore.manualExpenses || [])];
  }
  return exp;
}

export async function deleteBudgetExpenseAction(user: DemoUser, expenseId: string): Promise<void> {
  if (isMongoConnected()) {
    const deleted = await BudgetExpenseModel.findOneAndDelete({
      id: expenseId,
      userId: user.id,
    }).lean();
    if (!deleted) throw new ApiError(404, 'Expense record not found.');
    return;
  }
  const before = (localStore.manualExpenses || []).length;
  localStore.manualExpenses = (localStore.manualExpenses || []).filter(
    (e) => !(e.id === expenseId && e.userId === user.id)
  );
  if (localStore.manualExpenses.length === before) {
    throw new ApiError(404, 'Expense record not found.');
  }
}

export async function upsertMenuItemAction(
  actor: DemoUser,
  item: Omit<MenuItem, 'id'> & { id?: string }
): Promise<MenuItem> {
  if (actor.role === 'RESTAURANT_PARTNER' && actor.restaurantId && actor.restaurantId !== item.restaurantId) {
    throw new ApiError(403, 'You can only manage menu items for your own kitchen.');
  }
  if (!item.name?.trim() || item.price <= 0) {
    throw new ApiError(400, 'Dish name and positive price are required.');
  }
  const finalItem: MenuItem = {
    ...item,
    id: item.id || `item-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    name: item.name.trim(),
    price: Math.round(item.price),
    originalPrice: Math.max(Math.round(item.price), Math.round(item.originalPrice || item.price)),
  };

  if (isMongoConnected()) {
    await MenuItemModel.findOneAndUpdate(
      { id: finalItem.id },
      { $set: { ...finalItem, _id: finalItem.id } },
      { upsert: true, new: true }
    );
  } else {
    const idx = localStore.menuItems.findIndex((m) => m.id === finalItem.id);
    if (idx >= 0) localStore.menuItems[idx] = finalItem;
    else localStore.menuItems.unshift(finalItem);
  }
  broadcastRealtimeEvent('ecosystem:update', { campusId: finalItem.campusId });
  return finalItem;
}

export async function deleteMenuItemAction(actor: DemoUser, itemId: string): Promise<void> {
  if (isMongoConnected()) {
    const existing = await MenuItemModel.findOne({ id: itemId }).lean();
    if (!existing) throw new ApiError(404, 'Menu item not found.');
    if (
      actor.role === 'RESTAURANT_PARTNER' &&
      actor.restaurantId &&
      actor.restaurantId !== existing.restaurantId
    ) {
      throw new ApiError(403, 'You can only remove dishes from your own kitchen.');
    }
    await MenuItemModel.deleteOne({ id: itemId });
    broadcastRealtimeEvent('ecosystem:update', { campusId: existing.campusId });
    return;
  }
  const existing = localStore.menuItems.find((m) => m.id === itemId);
  if (!existing) throw new ApiError(404, 'Menu item not found.');
  if (
    actor.role === 'RESTAURANT_PARTNER' &&
    actor.restaurantId &&
    actor.restaurantId !== existing.restaurantId
  ) {
    throw new ApiError(403, 'You can only remove dishes from your own kitchen.');
  }
  localStore.menuItems = localStore.menuItems.filter((m) => m.id !== itemId);
  broadcastRealtimeEvent('ecosystem:update', { campusId: existing.campusId });
}

export async function onboardRestaurantAction(
  actor: DemoUser,
  input: Omit<Restaurant, 'id' | 'approved' | 'rating' | 'reviewCount'>
): Promise<Restaurant> {
  if (!input.name?.trim()) throw new ApiError(400, 'Kitchen name is required.');
  const restaurant: Restaurant = {
    ...input,
    id: `rest-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    approved: false,
    rating: 4.3,
    reviewCount: 1,
  };
  if (isMongoConnected()) {
    await RestaurantModel.create({ ...restaurant, _id: restaurant.id, ownerUserId: actor.id });
    if (actor.role === 'RESTAURANT_PARTNER' && !actor.restaurantId) {
      await UserModel.updateOne({ id: actor.id }, { $set: { restaurantId: restaurant.id } });
    }
  } else {
    localStore.restaurants.unshift(restaurant);
    if (actor.role === 'RESTAURANT_PARTNER' && !actor.restaurantId) {
      const u = localStore.users.find((x) => x.id === actor.id);
      if (u) u.restaurantId = restaurant.id;
    }
  }
  broadcastRealtimeEvent('ecosystem:update', { campusId: restaurant.campusId });
  return restaurant;
}

export async function updateRestaurantProfileAction(
  actor: DemoUser,
  restaurantId: string,
  patch: Partial<
    Pick<
      Restaurant,
      'tagline' | 'studentOfferBadge' | 'deliveryEstimate' | 'pickupEstimate' | 'operatingHours' | 'priceForTwo'
    >
  >
): Promise<Restaurant> {
  if (actor.role === 'RESTAURANT_PARTNER' && actor.restaurantId !== restaurantId) {
    throw new ApiError(403, 'You can only edit your own restaurant profile.');
  }
  if (isMongoConnected()) {
    const updated = await RestaurantModel.findOneAndUpdate(
      { id: restaurantId },
      { $set: patch },
      { new: true }
    ).lean();
    if (!updated) throw new ApiError(404, 'Restaurant not found.');
    return stripMongoDoc(updated as unknown as Record<string, unknown>) as unknown as Restaurant;
  }
  const r = localStore.restaurants.find((x) => x.id === restaurantId);
  if (!r) throw new ApiError(404, 'Restaurant not found.');
  Object.assign(r, patch);
  return r;
}

export async function toggleRestaurantApprovalAction(
  restaurantId: string,
  actor?: DemoUser
): Promise<Restaurant> {
  if (isMongoConnected()) {
    const existing = await RestaurantModel.findOne({ id: restaurantId }).lean();
    if (!existing) throw new ApiError(404, 'Restaurant not found.');
    const updated = await RestaurantModel.findOneAndUpdate(
      { id: restaurantId },
      { $set: { approved: !existing.approved } },
      { new: true }
    ).lean();
    if (actor) {
      await recordAuditLog({
        actor,
        action: !existing.approved ? 'RESTAURANT_APPROVED' : 'RESTAURANT_SUSPENDED',
        targetType: 'RESTAURANT',
        targetId: restaurantId,
        campusId: existing.campusId,
        summary: `${existing.name} -> ${!existing.approved ? 'APPROVED' : 'SUSPENDED'}`,
      });
    }
    broadcastRealtimeEvent('ecosystem:update', { campusId: existing.campusId });
    return stripMongoDoc(updated as unknown as Record<string, unknown>) as unknown as Restaurant;
  }
  const r = localStore.restaurants.find((x) => x.id === restaurantId);
  if (!r) throw new ApiError(404, 'Restaurant not found.');
  r.approved = !r.approved;
  if (actor) {
    await recordAuditLog({
      actor,
      action: r.approved ? 'RESTAURANT_APPROVED' : 'RESTAURANT_SUSPENDED',
      targetType: 'RESTAURANT',
      targetId: restaurantId,
      campusId: r.campusId,
      summary: `${r.name} -> ${r.approved ? 'APPROVED' : 'SUSPENDED'}`,
    });
  }
  broadcastRealtimeEvent('ecosystem:update', { campusId: r.campusId });
  return r;
}

export async function toggleStudentVerificationAction(
  actor: DemoUser,
  studentId: string,
  requestedStatus?: 'SIMULATED_VERIFIED' | 'PENDING'
): Promise<DemoUser> {
  if (isMongoConnected()) {
    const existing = await UserModel.findOne({ id: studentId }).lean();
    if (!existing) throw new ApiError(404, 'Student account not found.');
    if (actor.role === 'CAMPUS_ADMIN' && existing.campusId !== actor.campusId) {
      throw new ApiError(403, 'Campus Admins can only verify students in their assigned campus.');
    }
    const nextStatus =
      requestedStatus ||
      (existing.verificationStatus === 'SIMULATED_VERIFIED' ? 'PENDING' : 'SIMULATED_VERIFIED');
    const updated = await UserModel.findOneAndUpdate(
      { id: studentId },
      {
        $set: {
          verificationStatus: nextStatus,
          ...(nextStatus === 'SIMULATED_VERIFIED' ? { studentPassActive: true } : {}),
        },
      },
      { new: true }
    ).lean();
    await addNotificationRecord({
      userId: studentId,
      campusId: existing.campusId,
      title: 'Student Verification Updated',
      message: `Your student verification status is now ${nextStatus.replace(/_/g, ' ')}.`,
    });
    await recordAuditLog({
      actor,
      action: 'STUDENT_VERIFICATION_UPDATED',
      targetType: 'USER',
      targetId: studentId,
      campusId: existing.campusId,
      summary: `${existing.email} -> ${nextStatus}`,
    });
    return sanitizePublicUser(
      stripMongoDoc(updated as unknown as Record<string, unknown>) as unknown as DemoUser
    );
  }
  const stu = localStore.users.find((u) => u.id === studentId);
  if (!stu) throw new ApiError(404, 'Student account not found.');
  if (actor.role === 'CAMPUS_ADMIN' && stu.campusId !== actor.campusId) {
    throw new ApiError(403, 'Campus Admins can only verify students in their assigned campus.');
  }
  stu.verificationStatus =
    requestedStatus ||
    (stu.verificationStatus === 'SIMULATED_VERIFIED' ? 'PENDING' : 'SIMULATED_VERIFIED');
  if (stu.verificationStatus === 'SIMULATED_VERIFIED') stu.studentPassActive = true;
  await addNotificationRecord({
    userId: studentId,
    campusId: stu.campusId,
    title: 'Student Verification Updated',
    message: `Your student verification status is now ${stu.verificationStatus.replace(/_/g, ' ')}.`,
  });
  await recordAuditLog({
    actor,
    action: 'STUDENT_VERIFICATION_UPDATED',
    targetType: 'USER',
    targetId: studentId,
    campusId: stu.campusId,
    summary: `${stu.email} -> ${stu.verificationStatus}`,
  });
  return sanitizePublicUser(stu);
}

export async function updateUserRoleAdminAction(
  userId: string,
  role: UserRole,
  actor?: DemoUser
): Promise<DemoUser> {
  if (isMongoConnected()) {
    const updated = await UserModel.findOneAndUpdate(
      { id: userId },
      { $set: { role } },
      { new: true }
    ).lean();
    if (!updated) throw new ApiError(404, 'User not found.');
    if (actor) {
      await recordAuditLog({
        actor,
        action: 'USER_ROLE_CHANGED',
        targetType: 'USER',
        targetId: userId,
        campusId: updated.campusId,
        summary: `${updated.email} role changed to ${role}`,
      });
    }
    return sanitizePublicUser(
      stripMongoDoc(updated as unknown as Record<string, unknown>) as unknown as DemoUser
    );
  }
  const u = localStore.users.find((x) => x.id === userId);
  if (!u) throw new ApiError(404, 'User not found.');
  u.role = role;
  if (actor) {
    await recordAuditLog({
      actor,
      action: 'USER_ROLE_CHANGED',
      targetType: 'USER',
      targetId: userId,
      campusId: u.campusId,
      summary: `${u.email} role changed to ${role}`,
    });
  }
  return sanitizePublicUser(u);
}

export async function createCampusAction(input: Omit<Campus, 'id'>): Promise<Campus> {
  if (!input.collegeName?.trim() || !input.campusName?.trim()) {
    throw new ApiError(400, 'College name and campus name are required.');
  }
  const campus: Campus = {
    ...input,
    id: `cmp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
  };
  if (isMongoConnected()) {
    await CampusModel.create({ ...campus, _id: campus.id });
  } else {
    localStore.campuses.push(campus);
  }
  broadcastRealtimeEvent('ecosystem:update', { reason: 'campus_added' });
  return campus;
}

export async function addCampusLocationAction(
  campusId: string,
  field: 'hostels' | 'pickupHubs',
  name: string
): Promise<Campus> {
  const clean = name.trim();
  if (!clean) throw new ApiError(400, 'Location name is required.');
  if (isMongoConnected()) {
    const updated = await CampusModel.findOneAndUpdate(
      { id: campusId },
      { $addToSet: { [field]: clean } },
      { new: true }
    ).lean();
    if (!updated) throw new ApiError(404, 'Campus not found.');
    return stripMongoDoc(updated as unknown as Record<string, unknown>) as unknown as Campus;
  }
  const c = localStore.campuses.find((x) => x.id === campusId);
  if (!c) throw new ApiError(404, 'Campus not found.');
  if (!c[field].includes(clean)) c[field] = [...c[field], clean];
  return c;
}

export async function createCampaignAction(
  input: Omit<Campaign, 'id' | 'createdAt' | 'status'>
): Promise<Campaign> {
  const campaign: Campaign = {
    ...input,
    id: `camp-${Date.now()}`,
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
  };
  if (isMongoConnected()) {
    await CampaignModel.create({ ...campaign, _id: campaign.id });
  } else {
    localStore.campaigns = [campaign, ...(localStore.campaigns || [])];
  }
  return campaign;
}

export async function toggleCampaignAction(campaignId: string): Promise<Campaign> {
  if (isMongoConnected()) {
    const existing = await CampaignModel.findOne({ id: campaignId }).lean();
    if (!existing) throw new ApiError(404, 'Campaign not found.');
    const next = existing.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    const updated = await CampaignModel.findOneAndUpdate(
      { id: campaignId },
      { $set: { status: next } },
      { new: true }
    ).lean();
    return stripMongoDoc(updated as unknown as Record<string, unknown>) as unknown as Campaign;
  }
  const c = (localStore.campaigns || []).find((x) => x.id === campaignId);
  if (!c) throw new ApiError(404, 'Campaign not found.');
  c.status = c.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
  return c;
}

export async function createSupportTicketAction(
  user: DemoUser,
  input: Omit<SupportTicket, 'id' | 'userId' | 'userName' | 'campusId' | 'status' | 'createdAt'>
): Promise<SupportTicket> {
  if (!input.subject?.trim() || !input.message?.trim()) {
    throw new ApiError(400, 'Subject and message are required.');
  }
  const ticket: SupportTicket = {
    ...input,
    id: `tkt-${Date.now()}`,
    userId: user.id,
    userName: user.name,
    campusId: user.campusId,
    status: 'OPEN',
    createdAt: new Date().toISOString(),
  };
  if (isMongoConnected()) {
    await SupportTicketModel.create({ ...ticket, _id: ticket.id });
  } else {
    localStore.supportTickets = [ticket, ...(localStore.supportTickets || [])];
  }
  return ticket;
}

export async function toggleSupportTicketAction(
  actor: DemoUser,
  ticketId: string
): Promise<SupportTicket> {
  if (isMongoConnected()) {
    const existing = await SupportTicketModel.findOne({ id: ticketId }).lean();
    if (!existing) throw new ApiError(404, 'Ticket not found.');
    if (actor.role === 'CAMPUS_ADMIN' && existing.campusId !== actor.campusId) {
      throw new ApiError(403, 'Campus Admins can only manage tickets for their campus.');
    }
    const next = existing.status === 'OPEN' ? 'RESOLVED' : 'OPEN';
    const updated = await SupportTicketModel.findOneAndUpdate(
      { id: ticketId },
      { $set: { status: next } },
      { new: true }
    ).lean();
    await recordAuditLog({
      actor,
      action: 'SUPPORT_TICKET_UPDATED',
      targetType: 'SUPPORT_TICKET',
      targetId: ticketId,
      campusId: existing.campusId,
      summary: `Ticket "${existing.subject}" -> ${next}`,
    });
    return stripMongoDoc(updated as unknown as Record<string, unknown>) as unknown as SupportTicket;
  }
  const t = (localStore.supportTickets || []).find((x) => x.id === ticketId);
  if (!t) throw new ApiError(404, 'Ticket not found.');
  if (actor.role === 'CAMPUS_ADMIN' && t.campusId !== actor.campusId) {
    throw new ApiError(403, 'Campus Admins can only manage tickets for their campus.');
  }
  t.status = t.status === 'OPEN' ? 'RESOLVED' : 'OPEN';
  await recordAuditLog({
    actor,
    action: 'SUPPORT_TICKET_UPDATED',
    targetType: 'SUPPORT_TICKET',
    targetId: ticketId,
    campusId: t.campusId,
    summary: `Ticket "${t.subject}" -> ${t.status}`,
  });
  return t;
}

export async function markNotificationsReadAction(user: DemoUser): Promise<void> {
  if (isMongoConnected()) {
    await NotificationModel.updateMany(
      { $or: [{ userId: user.id }, { userId: 'ALL' }] },
      { $set: { read: true } }
    );
    return;
  }
  for (const n of localStore.notifications) {
    if (n.userId === user.id || n.userId === 'ALL') n.read = true;
  }
}

// ---------- CRAVING LEAVE, COMMUNITY LIKES/COMMENTS/GROUP ORDER, LEADERBOARD & FOOD REVIEWS ----------

export async function leaveCravingAtomicAction(user: DemoUser, cravingId: string): Promise<Craving> {
  return withEntityLock(`craving:${cravingId}`, async () => {
    if (isMongoConnected()) {
      const existing = await CravingModel.findOne({ id: cravingId }).lean();
      if (!existing) throw new ApiError(404, 'Craving pool not found.');
      if (existing.status !== 'GATHERING') {
        throw new ApiError(400, 'Cannot leave a craving pool after a restaurant offer is live.');
      }
      const participant = existing.participants.find((p) => p.userId === user.id);
      if (!participant) throw new ApiError(400, 'You have not joined this craving pool.');
      if (existing.creatorId === user.id && existing.participants.length <= 1) {
        throw new ApiError(400, 'As the sole creator, wait for peers or let the craving expire.');
      }

      const updated = await CravingModel.findOneAndUpdate(
        { id: cravingId, status: 'GATHERING', 'participants.userId': user.id },
        {
          $inc: { interestedCount: -participant.quantity },
          $pull: { participants: { userId: user.id } },
        },
        { new: true }
      ).lean();
      if (!updated) throw new ApiError(409, 'Could not leave craving pool.');
      await DemandPoolModel.updateOne(
        { campusId: existing.campusId, normalizedDishKey: existing.normalizedDishKey },
        { $inc: { totalInterested: -participant.quantity } }
      );
      const out = stripMongoDoc(updated as unknown as Record<string, unknown>) as unknown as Craving;
      broadcastRealtimeEvent('crave:update', { campusId: out.campusId, cravingId });
      return out;
    }

    const craving = localStore.cravings.find((c) => c.id === cravingId);
    if (!craving) throw new ApiError(404, 'Craving pool not found.');
    if (craving.status !== 'GATHERING') {
      throw new ApiError(400, 'Cannot leave a craving pool after a restaurant offer is live.');
    }
    const participant = craving.participants.find((p) => p.userId === user.id);
    if (!participant) throw new ApiError(400, 'You have not joined this craving pool.');
    if (craving.creatorId === user.id && craving.participants.length <= 1) {
      throw new ApiError(400, 'As the sole creator, wait for peers or let the craving expire.');
    }
    craving.participants = craving.participants.filter((p) => p.userId !== user.id);
    craving.interestedCount = Math.max(0, craving.interestedCount - participant.quantity);
    broadcastRealtimeEvent('crave:update', { campusId: craving.campusId, cravingId });
    return craving;
  });
}

export async function toggleLikeCommunityPostAction(user: DemoUser, postId: string): Promise<CommunityPost> {
  return withEntityLock(`post-like:${postId}`, async () => {
    if (isMongoConnected()) {
      const existing = await CommunityPostModel.findOne({ id: postId }).lean();
      if (!existing) throw new ApiError(404, 'Community post not found.');
      const likes = ((existing as unknown as CommunityPost).likes || []) as string[];
      const hasLiked = likes.includes(user.id);
      const updated = await CommunityPostModel.findOneAndUpdate(
        { id: postId },
        hasLiked ? { $pull: { likes: user.id } } : { $addToSet: { likes: user.id } },
        { new: true }
      ).lean();
      const out = stripMongoDoc(updated as unknown as Record<string, unknown>) as unknown as CommunityPost;
      broadcastRealtimeEvent('community:update', { campusId: out.campusId });
      return out;
    }
    const p = localStore.communityPosts.find((x) => x.id === postId);
    if (!p) throw new ApiError(404, 'Post not found.');
    const likes = p.likes || [];
    p.likes = likes.includes(user.id) ? likes.filter((id) => id !== user.id) : [...likes, user.id];
    broadcastRealtimeEvent('community:update', { campusId: p.campusId });
    return p;
  });
}

export async function addCommunityCommentAction(
  user: DemoUser,
  postId: string,
  text: string
): Promise<CommunityPost> {
  const clean = text.trim();
  if (!clean) throw new ApiError(400, 'Comment text cannot be empty.');
  const comment: CommunityComment = {
    id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    userId: user.id,
    userName: user.name,
    text: clean,
    createdAt: new Date().toISOString(),
  };
  if (isMongoConnected()) {
    const updated = await CommunityPostModel.findOneAndUpdate(
      { id: postId },
      { $push: { comments: comment } },
      { new: true }
    ).lean();
    if (!updated) throw new ApiError(404, 'Community post not found.');
    const out = stripMongoDoc(updated as unknown as Record<string, unknown>) as unknown as CommunityPost;
    broadcastRealtimeEvent('community:update', { campusId: out.campusId });
    return out;
  }
  const p = localStore.communityPosts.find((x) => x.id === postId);
  if (!p) throw new ApiError(404, 'Post not found.');
  p.comments = [...(p.comments || []), comment];
  broadcastRealtimeEvent('community:update', { campusId: p.campusId });
  return p;
}

export async function reportCommunityPostAction(
  actor: DemoUser,
  postId: string,
  reason: string
): Promise<CommunityPost> {
  if (isMongoConnected()) {
    const updated = await CommunityPostModel.findOneAndUpdate(
      { id: postId },
      { $set: { reported: true, reportReason: reason } },
      { new: true }
    ).lean();
    if (!updated) throw new ApiError(404, 'Post not found.');
    await recordAuditLog({
      actor,
      action: 'COMMUNITY_POST_REPORTED',
      targetType: 'COMMUNITY_POST',
      targetId: postId,
      campusId: updated.campusId,
      summary: `Reported "${updated.title}": ${reason}`,
    });
    return stripMongoDoc(updated as unknown as Record<string, unknown>) as unknown as CommunityPost;
  }
  const p = localStore.communityPosts.find((x) => x.id === postId);
  if (!p) throw new ApiError(404, 'Post not found.');
  p.reported = true;
  p.reportReason = reason;
  await recordAuditLog({
    actor,
    action: 'COMMUNITY_POST_REPORTED',
    targetType: 'COMMUNITY_POST',
    targetId: postId,
    campusId: p.campusId,
    summary: `Reported "${p.title}": ${reason}`,
  });
  return p;
}

export async function addGroupCartItemAction(
  user: DemoUser,
  postId: string,
  menuItemId: string,
  quantity = 1
): Promise<CommunityPost> {
  return withEntityLock(`group-cart:${postId}`, async () => {
    const qty = Math.max(1, Math.min(10, Math.round(quantity)));
    const dbItem = isMongoConnected()
      ? ((await MenuItemModel.findOne({ id: menuItemId }).lean()) as unknown as MenuItem | null)
      : localStore.menuItems.find((m) => m.id === menuItemId) || null;
    if (!dbItem || !dbItem.isAvailable) {
      throw new ApiError(400, 'Selected dish is unavailable for group ordering.');
    }
    const entry: GroupCartEntry = {
      id: `gc-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      userId: user.id,
      userName: user.name,
      menuItemId: dbItem.id,
      dishName: dbItem.name,
      price: dbItem.price,
      quantity: qty,
    };
    if (isMongoConnected()) {
      const existing = await CommunityPostModel.findOne({ id: postId }).lean();
      if (!existing) throw new ApiError(404, 'Group order post not found.');
      if (existing.campusId !== user.campusId && user.role === 'STUDENT') {
        throw new ApiError(403, 'You can only contribute to group orders on your active campus.');
      }
      if ((existing as unknown as CommunityPost).groupOrderCompleted) {
        throw new ApiError(400, 'This group order has already been checked out.');
      }
      const updated = await CommunityPostModel.findOneAndUpdate(
        { id: postId },
        {
          $push: { groupCartItems: entry },
          $addToSet: { joinedUserIds: user.id },
        },
        { new: true }
      ).lean();
      const out = stripMongoDoc(updated as unknown as Record<string, unknown>) as unknown as CommunityPost;
      broadcastRealtimeEvent('community:update', { campusId: out.campusId });
      return out;
    }
    const p = localStore.communityPosts.find((x) => x.id === postId);
    if (!p) throw new ApiError(404, 'Group order post not found.');
    if (p.campusId !== user.campusId && user.role === 'STUDENT') {
      throw new ApiError(403, 'You can only contribute to group orders on your active campus.');
    }
    if (p.groupOrderCompleted) throw new ApiError(400, 'This group order has already been checked out.');
    p.groupCartItems = [...(p.groupCartItems || []), entry];
    if (!(p.joinedUserIds || []).includes(user.id)) {
      p.joinedUserIds = [...(p.joinedUserIds || []), user.id];
      p.memberCount = (p.memberCount || 1) + 1;
    }
    broadcastRealtimeEvent('community:update', { campusId: p.campusId });
    return p;
  });
}

export async function checkoutGroupOrderAction(
  user: DemoUser,
  postId: string
): Promise<{ post: CommunityPost; orders: Order[] }> {
  return withEntityLock(`group-cart:${postId}`, async () => {
    const post = isMongoConnected()
      ? ((await CommunityPostModel.findOne({ id: postId }).lean()) as unknown as CommunityPost | null)
      : localStore.communityPosts.find((x) => x.id === postId) || null;
    if (!post) throw new ApiError(404, 'Group order post not found.');
    if (post.groupOrderCompleted) throw new ApiError(409, 'Group order already placed.');
    const items = post.groupCartItems || [];
    if (items.length === 0) throw new ApiError(400, 'Add at least one dish to the group cart first.');

    const groupTotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
    const eligibleForGroup50 =
      user.studentPassActive &&
      groupTotal >= 349 &&
      (!post.targetRestaurantId ||
        ['rest-nizam-biryani', 'rest-madras-parotta', 'rest-canteen-grill'].includes(
          post.targetRestaurantId
        ));

    const orders = await createOrdersFromCart(user, {
      items: items.map((i) => ({ menuItemId: i.menuItemId, quantity: i.quantity })),
      fulfilmentType: 'PICKUP',
      deliveryAddress: `${post.hostelTag || 'Hostel'} Shared Group Drop`,
      couponCode: eligibleForGroup50 ? 'GROUP50' : undefined,
      paymentMethod: 'STUDENT_WALLET',
      campusId: post.campusId,
    });

    if (isMongoConnected()) {
      const updated = await CommunityPostModel.findOneAndUpdate(
        { id: postId },
        { $set: { groupOrderCompleted: true } },
        { new: true }
      ).lean();
      broadcastRealtimeEvent('community:update', { campusId: post.campusId });
      return {
        post: stripMongoDoc(updated as unknown as Record<string, unknown>) as unknown as CommunityPost,
        orders,
      };
    }
    post.groupOrderCompleted = true;
    broadcastRealtimeEvent('community:update', { campusId: post.campusId });
    return { post, orders };
  });
}

export async function getCampusLeaderboardAction(campusId: string): Promise<
  Array<{ id: string; name: string; rewardPoints: number; verificationStatus: string; reviewCount: number }>
> {
  const users = isMongoConnected()
    ? ((await UserModel.find({ campusId, role: 'STUDENT' })
        .select('id name rewardPoints verificationStatus')
        .lean()) as unknown as DemoUser[])
    : localStore.users.filter((u) => u.campusId === campusId && u.role === 'STUDENT');

  const reviews = isMongoConnected()
    ? ((await FoodReviewModel.find({ campusId, moderationStatus: 'VISIBLE' })
        .select('userId')
        .lean()) as unknown as { userId: string }[])
    : (localStore.reviews || []).filter((r) => r.campusId === campusId && r.moderationStatus === 'VISIBLE');

  const reviewCountMap = new Map<string, number>();
  for (const r of reviews) {
    reviewCountMap.set(r.userId, (reviewCountMap.get(r.userId) || 0) + 1);
  }

  return users
    .map((u) => ({
      id: u.id,
      name: u.name,
      rewardPoints: u.rewardPoints || 0,
      verificationStatus: u.verificationStatus,
      reviewCount: reviewCountMap.get(u.id) || 0,
    }))
    .sort((a, b) => b.rewardPoints - a.rewardPoints)
    .slice(0, 8);
}

// ---------- CUSTOMER RATINGS & VERIFIED FOOD REVIEWS ----------

async function recomputeRatingsForTarget(menuItemId: string, restaurantId: string): Promise<void> {
  if (isMongoConnected()) {
    const [itemReviews, restReviews, dbRest] = await Promise.all([
      FoodReviewModel.find({ menuItemId, moderationStatus: 'VISIBLE' }).lean(),
      FoodReviewModel.find({ restaurantId, moderationStatus: 'VISIBLE' }).lean(),
      RestaurantModel.findOne({ id: restaurantId }).select('reviewCount rating').lean(),
    ]);
    if (itemReviews.length > 0) {
      const avgItem =
        Math.round((itemReviews.reduce((s, r) => s + r.rating, 0) / itemReviews.length) * 10) / 10;
      await MenuItemModel.updateOne({ id: menuItemId }, { $set: { rating: avgItem } });
    }
    if (restReviews.length > 0 && dbRest) {
      const avgRest =
        Math.round(
          (restReviews.reduce((s, r) => s + (r.restaurantRating || r.rating), 0) / restReviews.length) * 10
        ) / 10;
      await RestaurantModel.updateOne(
        { id: restaurantId },
        { $set: { rating: avgRest, reviewCount: Math.max(restReviews.length, Number(dbRest.reviewCount) || 1) } }
      );
    }
    return;
  }

  const allReviews = (localStore.reviews || []).filter((r) => r.moderationStatus === 'VISIBLE');
  const itemReviews = allReviews.filter((r) => r.menuItemId === menuItemId);
  if (itemReviews.length > 0) {
    const avgItem =
      Math.round((itemReviews.reduce((s, r) => s + r.rating, 0) / itemReviews.length) * 10) / 10;
    const item = localStore.menuItems.find((m) => m.id === menuItemId);
    if (item) item.rating = avgItem;
  }
  const restReviews = allReviews.filter((r) => r.restaurantId === restaurantId);
  if (restReviews.length > 0) {
    const avgRest =
      Math.round(
        (restReviews.reduce((s, r) => s + (r.restaurantRating || r.rating), 0) / restReviews.length) * 10
      ) / 10;
    const rest = localStore.restaurants.find((r) => r.id === restaurantId);
    if (rest) {
      rest.rating = avgRest;
      rest.reviewCount = Math.max(restReviews.length, rest.reviewCount);
    }
  }
}

export async function createFoodReviewAction(
  user: DemoUser,
  input: {
    orderId: string;
    menuItemId: string;
    rating: number;
    restaurantRating?: number;
    comment: string;
    photoUrl?: string;
  }
): Promise<FoodReview> {
  return withEntityLock(`review:${input.orderId}:${input.menuItemId}:${user.id}`, async () => {
    const order = isMongoConnected()
      ? ((await OrderModel.findOne({ id: input.orderId }).lean()) as unknown as Order | null)
      : localStore.orders.find((o) => o.id === input.orderId) || null;
    if (!order) throw new ApiError(404, 'Order not found.');
    if (order.userId !== user.id) {
      throw new ApiError(403, 'You can only review dishes from your own delivered orders.');
    }
    if (order.status !== 'DELIVERED') {
      throw new ApiError(400, 'Reviews can only be submitted after the order is marked DELIVERED.');
    }
    const orderedItem = order.items.find((i) => i.menuItemId === input.menuItemId);
    if (!orderedItem) {
      throw new ApiError(400, 'You can only review dishes that were included in this delivered order.');
    }

    const existingDup = isMongoConnected()
      ? await FoodReviewModel.findOne({
          orderId: input.orderId,
          menuItemId: input.menuItemId,
          userId: user.id,
        }).lean()
      : (localStore.reviews || []).find(
          (r) =>
            r.orderId === input.orderId &&
            r.menuItemId === input.menuItemId &&
            r.userId === user.id
        );
    if (existingDup) {
      throw new ApiError(409, 'You have already reviewed this dish for this order. You can edit your review instead.');
    }

    const review: FoodReview = {
      id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      orderId: order.id,
      userId: user.id,
      userName: user.name,
      campusId: order.campusId,
      restaurantId: order.restaurantId,
      restaurantName: order.restaurantName,
      menuItemId: orderedItem.menuItemId,
      dishName: orderedItem.name,
      rating: Math.max(1, Math.min(5, Math.round(input.rating))),
      restaurantRating: input.restaurantRating
        ? Math.max(1, Math.min(5, Math.round(input.restaurantRating)))
        : undefined,
      comment: input.comment.trim(),
      photoUrl: input.photoUrl || undefined,
      reported: false,
      moderationStatus: 'VISIBLE',
      isSimulatedDemo: Boolean(order.isSimulatedDemo),
      createdAt: new Date().toISOString(),
    };

    if (isMongoConnected()) {
      await FoodReviewModel.create({ ...review, _id: review.id });
      await UserModel.updateOne({ id: user.id }, { $inc: { rewardPoints: 15 } });
    } else {
      localStore.reviews = [review, ...(localStore.reviews || [])];
      const u = localStore.users.find((x) => x.id === user.id);
      if (u) u.rewardPoints += 15;
    }

    await recomputeRatingsForTarget(review.menuItemId, review.restaurantId);
    broadcastRealtimeEvent('ecosystem:update', { campusId: review.campusId });
    return review;
  });
}

export async function updateFoodReviewAction(
  user: DemoUser,
  reviewId: string,
  input: { rating: number; restaurantRating?: number; comment: string; photoUrl?: string }
): Promise<FoodReview> {
  const nowIso = new Date().toISOString();
  if (isMongoConnected()) {
    const existing = await FoodReviewModel.findOne({ id: reviewId }).lean();
    if (!existing) throw new ApiError(404, 'Review not found.');
    if (existing.userId !== user.id && user.role !== 'PLATFORM_ADMIN') {
      throw new ApiError(403, 'You can only edit your own reviews.');
    }
    const updated = await FoodReviewModel.findOneAndUpdate(
      { id: reviewId },
      {
        $set: {
          rating: Math.max(1, Math.min(5, Math.round(input.rating))),
          restaurantRating: input.restaurantRating
            ? Math.max(1, Math.min(5, Math.round(input.restaurantRating)))
            : existing.restaurantRating,
          comment: input.comment.trim(),
          ...(input.photoUrl ? { photoUrl: input.photoUrl } : {}),
          updatedAt: nowIso,
        },
      },
      { new: true }
    ).lean();
    const out = stripMongoDoc(updated as unknown as Record<string, unknown>) as unknown as FoodReview;
    await recomputeRatingsForTarget(out.menuItemId, out.restaurantId);
    broadcastRealtimeEvent('ecosystem:update', { campusId: out.campusId });
    return out;
  }

  const r = (localStore.reviews || []).find((x) => x.id === reviewId);
  if (!r) throw new ApiError(404, 'Review not found.');
  if (r.userId !== user.id && user.role !== 'PLATFORM_ADMIN') {
    throw new ApiError(403, 'You can only edit your own reviews.');
  }
  r.rating = Math.max(1, Math.min(5, Math.round(input.rating)));
  if (input.restaurantRating) {
    r.restaurantRating = Math.max(1, Math.min(5, Math.round(input.restaurantRating)));
  }
  r.comment = input.comment.trim();
  if (input.photoUrl) r.photoUrl = input.photoUrl;
  r.updatedAt = nowIso;
  await recomputeRatingsForTarget(r.menuItemId, r.restaurantId);
  broadcastRealtimeEvent('ecosystem:update', { campusId: r.campusId });
  return r;
}

export async function replyToFoodReviewAction(
  actor: DemoUser,
  reviewId: string,
  reply: string
): Promise<FoodReview> {
  const nowIso = new Date().toISOString();
  if (isMongoConnected()) {
    const existing = await FoodReviewModel.findOne({ id: reviewId }).lean();
    if (!existing) throw new ApiError(404, 'Review not found.');
    if (actor.role === 'RESTAURANT_PARTNER' && actor.restaurantId !== existing.restaurantId) {
      throw new ApiError(403, 'You can only reply to reviews for your own restaurant.');
    }
    const updated = await FoodReviewModel.findOneAndUpdate(
      { id: reviewId },
      { $set: { partnerReply: reply.trim(), partnerRepliedAt: nowIso } },
      { new: true }
    ).lean();
    const out = stripMongoDoc(updated as unknown as Record<string, unknown>) as unknown as FoodReview;
    await addNotificationRecord({
      userId: out.userId,
      campusId: out.campusId,
      title: `${out.restaurantName} replied to your review`,
      message: out.partnerReply || '',
    });
    broadcastRealtimeEvent('ecosystem:update', { campusId: out.campusId });
    return out;
  }

  const r = (localStore.reviews || []).find((x) => x.id === reviewId);
  if (!r) throw new ApiError(404, 'Review not found.');
  if (actor.role === 'RESTAURANT_PARTNER' && actor.restaurantId !== r.restaurantId) {
    throw new ApiError(403, 'You can only reply to reviews for your own restaurant.');
  }
  r.partnerReply = reply.trim();
  r.partnerRepliedAt = nowIso;
  await addNotificationRecord({
    userId: r.userId,
    campusId: r.campusId,
    title: `${r.restaurantName} replied to your review`,
    message: r.partnerReply,
  });
  broadcastRealtimeEvent('ecosystem:update', { campusId: r.campusId });
  return r;
}

export async function reportFoodReviewAction(
  actor: DemoUser,
  reviewId: string,
  reason: string
): Promise<FoodReview> {
  if (isMongoConnected()) {
    const updated = await FoodReviewModel.findOneAndUpdate(
      { id: reviewId },
      { $set: { reported: true, reportReason: reason } },
      { new: true }
    ).lean();
    if (!updated) throw new ApiError(404, 'Review not found.');
    await recordAuditLog({
      actor,
      action: 'REVIEW_REPORTED',
      targetType: 'FOOD_REVIEW',
      targetId: reviewId,
      campusId: updated.campusId,
      summary: `Flagged review on ${updated.dishName}: ${reason}`,
    });
    return stripMongoDoc(updated as unknown as Record<string, unknown>) as unknown as FoodReview;
  }
  const r = (localStore.reviews || []).find((x) => x.id === reviewId);
  if (!r) throw new ApiError(404, 'Review not found.');
  r.reported = true;
  r.reportReason = reason;
  await recordAuditLog({
    actor,
    action: 'REVIEW_REPORTED',
    targetType: 'FOOD_REVIEW',
    targetId: reviewId,
    campusId: r.campusId,
    summary: `Flagged review on ${r.dishName}: ${reason}`,
  });
  return r;
}

export async function moderateFoodReviewAction(
  actor: DemoUser,
  reviewId: string,
  status: 'VISIBLE' | 'HIDDEN'
): Promise<FoodReview> {
  if (actor.role !== 'CAMPUS_ADMIN' && actor.role !== 'PLATFORM_ADMIN') {
    throw new ApiError(403, 'Only admins can moderate customer reviews.');
  }
  if (isMongoConnected()) {
    const existing = await FoodReviewModel.findOne({ id: reviewId }).lean();
    if (!existing) throw new ApiError(404, 'Review not found.');
    if (actor.role === 'CAMPUS_ADMIN' && existing.campusId !== actor.campusId) {
      throw new ApiError(403, 'Campus Admins can only moderate reviews on their assigned campus.');
    }
    const updated = await FoodReviewModel.findOneAndUpdate(
      { id: reviewId },
      { $set: { moderationStatus: status, reported: status === 'VISIBLE' ? false : existing.reported } },
      { new: true }
    ).lean();
    const out = stripMongoDoc(updated as unknown as Record<string, unknown>) as unknown as FoodReview;
    await recomputeRatingsForTarget(out.menuItemId, out.restaurantId);
    await recordAuditLog({
      actor,
      action: 'REVIEW_MODERATED',
      targetType: 'FOOD_REVIEW',
      targetId: reviewId,
      campusId: out.campusId,
      summary: `Set review on ${out.dishName} -> ${status}`,
    });
    broadcastRealtimeEvent('ecosystem:update', { campusId: out.campusId });
    return out;
  }

  const r = (localStore.reviews || []).find((x) => x.id === reviewId);
  if (!r) throw new ApiError(404, 'Review not found.');
  if (actor.role === 'CAMPUS_ADMIN' && r.campusId !== actor.campusId) {
    throw new ApiError(403, 'Campus Admins can only moderate reviews on their assigned campus.');
  }
  r.moderationStatus = status;
  if (status === 'VISIBLE') r.reported = false;
  await recomputeRatingsForTarget(r.menuItemId, r.restaurantId);
  await recordAuditLog({
    actor,
    action: 'REVIEW_MODERATED',
    targetType: 'FOOD_REVIEW',
    targetId: reviewId,
    campusId: r.campusId,
    summary: `Set review on ${r.dishName} -> ${status}`,
  });
  broadcastRealtimeEvent('ecosystem:update', { campusId: r.campusId });
  return r;
}
