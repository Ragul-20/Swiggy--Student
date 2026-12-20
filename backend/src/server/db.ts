import mongoose from 'mongoose';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { INITIAL_ECOSYSTEM_STATE } from '../data/seedData.ts';
import {
  BudgetExpenseModel,
  CampaignModel,
  CampusModel,
  CommunityPollModel,
  CommunityPostModel,
  CouponModel,
  CravingModel,
  DemandPoolModel,
  FoodDropModel,
  FoodReviewModel,
  MenuItemModel,
  NotificationModel,
  OrderModel,
  PaymentModel,
  RestaurantModel,
  SupportTicketModel,
  UserModel,
} from './models.ts';

let mongoConnectPromise: Promise<boolean> | null = null;
let mongoConnectedState = false;
let lastMongoError: string | null = null;

export function isMongoConfigured(): boolean {
  const uri = process.env.MONGODB_URI?.trim();
  return Boolean(
    uri &&
      !uri.includes('YOUR_MONGODB_URI') &&
      !uri.includes('<username>') &&
      (uri.startsWith('mongodb://') || uri.startsWith('mongodb+srv://'))
  );
}

export function isMongoConnected(): boolean {
  return mongoConnectedState && mongoose.connection.readyState === 1;
}

export function getLastMongoError(): string | null {
  return lastMongoError;
}

export function hashPassword(plain: string): string {
  const rounds = process.env.NODE_ENV === 'production' ? 12 : 10;
  return bcrypt.hashSync(plain, rounds);
}

export function verifyPassword(plain: string, storedHash: string): boolean {
  if (!storedHash) return false;
  if (storedHash.startsWith('$2')) {
    try {
      return bcrypt.compareSync(plain, storedHash);
    } catch {
      return false;
    }
  }
  if (!storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(plain, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export async function runInMongoTransaction<T>(
  work: (session: mongoose.ClientSession | null) => Promise<T>
): Promise<T> {
  if (!isMongoConnected()) {
    return work(null);
  }
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (
      msg.includes('Transaction numbers are only allowed on a replica set') ||
      msg.includes('transactions are not supported')
    ) {
      return work(null);
    }
    throw err;
  } finally {
    await session.endSession();
  }
}

export function normalizeDishPoolKey(dishName: string): string {
  return dishName
    .toLowerCase()
    .replace(/\b(under|rs|inr|for|with|plate|bowl|please|need|want)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 3)
    .join('_') || 'campus_craving';
}

export async function seedMongoIfEmpty(): Promise<void> {
  const existingCampuses = await CampusModel.countDocuments();
  if (existingCampuses > 0) return;

  const seed = INITIAL_ECOSYSTEM_STATE;
  const defaultDemoPass = hashPassword('demo123');

  await Promise.all([
    CampusModel.insertMany(seed.campuses.map((c) => ({ ...c, _id: c.id }))),
    UserModel.insertMany(
      seed.users.map((u) => ({
        ...u,
        dailyBudget: u.dailyBudget ?? 150,
        emailVerified: u.emailVerified ?? true,
        _id: u.id,
        passwordHash: defaultDemoPass,
      }))
    ),
    RestaurantModel.insertMany(
      seed.restaurants.map((r) => ({
        ...r,
        _id: r.id,
      }))
    ),
    MenuItemModel.insertMany(seed.menuItems.map((m) => ({ ...m, _id: m.id }))),
    CravingModel.insertMany(
      seed.cravings.map((c) => ({
        ...c,
        _id: c.id,
        normalizedDishKey: normalizeDishPoolKey(c.dishName),
      }))
    ),
    FoodDropModel.insertMany(seed.foodDrops.map((d) => ({ ...d, _id: d.id }))),
    OrderModel.insertMany(seed.orders.map((o) => ({ ...o, _id: o.id }))),
    PaymentModel.insertMany(
      seed.orders.map((o) => ({
        _id: `pay-${o.id}`,
        id: `pay-${o.id}`,
        referenceType: 'ORDER' as const,
        referenceId: o.id,
        userId: o.userId,
        campusId: o.campusId,
        amount: o.totalAmount,
        paymentMethod: o.paymentMethod || 'UPI_DEMO',
        status: (o.paymentStatus || 'SIMULATED_PAID') as 'SIMULATED_PAID',
        createdAt: o.createdAt,
      }))
    ),
    CouponModel.insertMany(seed.coupons.map((c) => ({ ...c, _id: c.id }))),
    CommunityPostModel.insertMany(seed.communityPosts.map((p) => ({ ...p, _id: p.id }))),
    CommunityPollModel.insertMany(seed.communityPolls.map((p) => ({ ...p, _id: p.id }))),
    NotificationModel.insertMany(seed.notifications.map((n) => ({ ...n, _id: n.id }))),
    BudgetExpenseModel.insertMany((seed.manualExpenses || []).map((e) => ({ ...e, _id: e.id }))),
    CampaignModel.insertMany((seed.campaigns || []).map((c) => ({ ...c, _id: c.id }))),
    SupportTicketModel.insertMany((seed.supportTickets || []).map((t) => ({ ...t, _id: t.id }))),
    FoodReviewModel.insertMany((seed.reviews || []).map((r) => ({ ...r, _id: r.id }))),
  ]);

  // Seed demand pools from initial cravings
  const poolMap = new Map<
    string,
    {
      campusId: string;
      normalizedDishKey: string;
      dishName: string;
      category: string;
      totalInterested: number;
      budgets: number[];
      cravingIds: string[];
      linkedDropId?: string;
      status: 'GATHERING' | 'OFFER_LIVE' | 'FULFILLED' | 'EXPIRED';
    }
  >();
  for (const c of seed.cravings) {
    const key = normalizeDishPoolKey(c.dishName);
    const mapKey = `${c.campusId}::${key}`;
    const existing = poolMap.get(mapKey);
    if (existing) {
      existing.totalInterested += c.interestedCount;
      existing.budgets.push(c.maxBudget);
      existing.cravingIds.push(c.id);
      if (c.linkedDropId) existing.linkedDropId = c.linkedDropId;
      if (c.status === 'OFFER_LIVE') existing.status = 'OFFER_LIVE';
    } else {
      poolMap.set(mapKey, {
        campusId: c.campusId,
        normalizedDishKey: key,
        dishName: c.dishName,
        category: c.category,
        totalInterested: c.interestedCount,
        budgets: [c.maxBudget],
        cravingIds: [c.id],
        linkedDropId: c.linkedDropId,
        status: c.status,
      });
    }
  }
  if (poolMap.size > 0) {
    await DemandPoolModel.insertMany(
      Array.from(poolMap.entries()).map(([key, pool]) => ({
        _id: `pool-${key}`,
        id: `pool-${key}`,
        campusId: pool.campusId,
        normalizedDishKey: pool.normalizedDishKey,
        dishName: pool.dishName,
        category: pool.category,
        totalInterested: pool.totalInterested,
        avgMaxBudget: Math.round(pool.budgets.reduce((s, n) => s + n, 0) / pool.budgets.length),
        cravingIds: pool.cravingIds,
        linkedDropId: pool.linkedDropId,
        status: pool.status,
      }))
    );
  }
}

export async function connectMongoIfConfigured(): Promise<boolean> {
  if (!isMongoConfigured()) {
    mongoConnectedState = false;
    return false;
  }
  if (mongoose.connection.readyState === 1) {
    mongoConnectedState = true;
    return true;
  }
  if (mongoConnectPromise) return mongoConnectPromise;

  mongoConnectPromise = (async () => {
    try {
      const uri = process.env.MONGODB_URI!.trim();
      const dbName = process.env.MONGODB_DB_NAME?.trim() || 'swiggy_student';
      mongoose.set('sanitizeFilter', true);
      await mongoose.connect(uri, {
        dbName,
        serverSelectionTimeoutMS: 6000,
      });
      await seedMongoIfEmpty();
      mongoConnectedState = true;
      lastMongoError = null;
      console.log(`Connected to MongoDB (${dbName})`);
      return true;
    } catch (err) {
      mongoConnectedState = false;
      lastMongoError = err instanceof Error ? err.message : 'MongoDB connection failed';
      console.warn('MongoDB unavailable, running in Persistent Local Demo fallback:', lastMongoError);
      return false;
    } finally {
      mongoConnectPromise = null;
    }
  })();

  return mongoConnectPromise;
}
