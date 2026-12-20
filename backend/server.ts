import express, { type NextFunction, type Request, type Response } from 'express';
import dotenv from 'dotenv';
import fs from 'fs';
import helmet from 'helmet';
import http from 'http';
import path from 'path';
import type { z } from 'zod';
import type { EcosystemState, MenuItem, Restaurant } from './src/types/swiggy.ts';
import {
  clearAuthCookie,
  clearLocalRefreshTokens,
  getSessionIdFromRequest,
  hasConfiguredJwtSecrets,
  isDemoLoginConfigured,
  isDemoServerAllowed,
  isPlatformAdminDemoConfigured,
  issueSessionTokens,
  listActiveUserSessions,
  optionalAuth,
  parseCookies,
  requireAuth,
  requireRole,
  resolveUserById,
  revokeAllUserSessions,
  revokeSessionFromRequest,
  rotateRefreshSession,
  sanitizePublicUser,
  verifyRecoveryToken,
  type AuthenticatedRequest,
} from './src/server/authService.ts';
import {
  connectMongoIfConfigured,
  isMongoConfigured,
  isMongoConnected,
  resetMongoDevEcosystem,
} from './src/server/db.ts';
import {
  generateAiFoodRecommendation,
  getGeminiModel,
  isGeminiConfigured,
} from './src/server/aiService.ts';
import {
  callSwiggyMcpTool,
  getSwiggyMcpStatus,
  listSwiggyMcpTools,
  type SwiggyMcpVertical,
} from './src/server/swiggyMcpService.ts';
import {
  checkRedisConnectionHealth,
  clearRateLimitBuckets,
  enforceRateLimit,
  extractClientKey,
  isRedisConfigured,
} from './src/server/rateLimit.ts';
import {
  isResendConfigured,
  sendTransactionalEmail,
} from './src/server/emailService.ts';
import { getRealtimeStatus, registerRealtimeClient } from './src/server/realtime.ts';
import {
  createCsrfOriginGuard,
  logSecurityEvent,
  rejectNoSqlInjection,
} from './src/server/security.ts';
import {
  addCampusLocationAction,
  addCommunityCommentAction,
  addGroupCartItemAction,
  advanceDropStageAction,
  ApiError,
  cancelOwnOrderAction,
  changeOwnPasswordAction,
  checkoutGroupOrderAction,
  confirmFoodDropAtomicAction,
  consumePasswordResetTokenAction,
  createBudgetExpenseAction,
  createCampaignAction,
  createCampusAction,
  createCommunityPollAction,
  createCommunityPostAction,
  createCouponAction,
  createCravingAction,
  createFoodDropAction,
  createFoodReviewAction,
  createOrdersFromCart,
  createPasswordResetTokenAction,
  createSupportTicketAction,
  createUserByAdminAction,
  deleteBudgetExpenseAction,
  deleteCommunityPostAction,
  deleteMenuItemAction,
  expireFoodDropAtomicAction,
  findOrCreatePhoneUser,
  getAuditLogsForActor,
  getCampusCraveSlotsAction,
  getCampusLeaderboardAction,
  getDemoAccountsList,
  getLocalStoreSnapshot,
  getMyOrdersAction,
  getOrderByIdForActorAction,
  getPublicLandingCatalog,
  getScopedWorkspaceState,
  SEEDED_DEMO_USER_IDS,
  joinCommunityPostAction,
  joinCravingAtomicAction,
  leaveCravingAtomicAction,
  loginUserWithEmail,
  markNotificationsReadAction,
  moderateFoodReviewAction,
  onboardRestaurantAction,
  recordAuditLog,
  redeemRewardPointsAtomicAction,
  referFriendBonusAction,
  refreshLocalDemoPasswords,
  registerUserAccount,
  replaceLocalStore,
  replyToFoodReviewAction,
  reportCommunityPostAction,
  reportFoodReviewAction,
  requestAccountDeletionAction,
  requestEmailVerificationAction,
  resetLocalStore,
  toggleCampaignAction,
  toggleLikeCommunityPostAction,
  toggleRestaurantApprovalAction,
  toggleStudentVerificationAction,
  toggleSupportTicketAction,
  updateDeliverySlotStatusAction,
  updateFoodReviewAction,
  updateOrderStatusAction,
  updateOwnProfile,
  updateRestaurantProfileAction,
  updateUserPassword,
  updateUserRoleAdminAction,
  upsertMenuItemAction,
  verifyEmailWithTokenAction,
  voteCommunityPollAction,
  withIdempotency,
} from './src/server/storeService.ts';
import {
  adminCreateUserSchema,
  aiChatSchema,
  budgetExpenseSchema,
  campaignSchema,
  campusLocationSchema,
  campusSchema,
  changePasswordSchema,
  communityCommentSchema,
  communityPollSchema,
  communityPostSchema,
  confirmFoodDropSchema,
  createCouponSchema,
  createCravingSchema,
  createFoodDropSchema,
  createReviewSchema,
  deleteAccountRequestSchema,
  dishImageUploadSchema,
  dropStageSchema,
  forgotPasswordSchema,
  groupCartItemSchema,
  joinCravingSchema,
  loginSchema,
  menuItemSchema,
  moderateReviewSchema,
  orderStatusSchema,
  otpSendSchema,
  otpVerifySchema,
  placeOrderSchema,
  pollVoteSchema,
  profileUpdateSchema,
  redeemPointsSchema,
  registerSchema,
  replyReviewSchema,
  reportContentSchema,
  resetPasswordSchema,
  restaurantOnboardSchema,
  restaurantUpdateSchema,
  supportTicketSchema,
  updateDeliverySlotSchema,
  updateReviewSchema,
} from './src/server/validation.ts';

const envCandidates = [
  path.resolve(import.meta.dirname, '.env'),
  path.resolve(process.cwd(), '.env'),
  path.resolve(import.meta.dirname, '../.env'),
];
for (const candidate of envCandidates) {
  if (fs.existsSync(candidate)) {
    dotenv.config({ path: candidate });
  }
}

const app = express();
const BASE_PORT = Number(process.env.PORT) || 5000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

app.set('trust proxy', 1);

function buildTrustedOrigins(): Set<string> {
  const origins = new Set<string>();
  for (const rawList of [
    process.env.FRONTEND_URL,
    process.env.APP_URL,
    process.env.ALLOWED_ORIGINS,
  ]) {
    const entries = rawList?.split(',') || [];
    for (const item of entries) {
      const trimmed = item.trim();
      if (!trimmed) continue;
      try {
        origins.add(new URL(trimmed).origin);
      } catch {
        // Ignore malformed origin URL
      }
    }
  }
  if (!IS_PRODUCTION) {
    for (let port = BASE_PORT; port < BASE_PORT + 10; port += 1) {
      origins.add(`http://localhost:${port}`);
      origins.add(`http://127.0.0.1:${port}`);
    }
    origins.add('http://localhost:3000');
    origins.add('http://127.0.0.1:3000');
  }
  return origins;
}

const trustedOrigins = buildTrustedOrigins();

function isLoopbackHost(hostHeader: string | undefined): boolean {
  if (!hostHeader) return false;
  const hostname = hostHeader.split(':')[0].toLowerCase();
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
}

app.use(
  helmet({
    contentSecurityPolicy: IS_PRODUCTION
      ? {
        directives: {
          defaultSrc: ["'self'"],
          imgSrc: ["'self'", 'data:', 'https:'],
          styleSrc: ["'self'", "'unsafe-inline'", 'https:'],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          connectSrc: ["'self'", 'https:'],
        },
      }
      : false,
    crossOriginEmbedderPolicy: false,
  })
);

app.use((req: Request, res: Response, next: NextFunction) => {
  const origin = req.headers.origin;
  const isTrustedOrigin = origin ? trustedOrigins.has(origin) : false;

  if (origin) {
    if (isTrustedOrigin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type,Authorization,X-Demo-Token,Idempotency-Key'
      );
    } else if (req.method === 'OPTIONS') {
      res.status(403).json({ error: 'CORS origin not allowed.' });
      return;
    }
  }

  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

// Dish image uploads support base64 up to ~3.5MB; all other JSON routes bounded at 2MB
const uploadJsonParser = express.json({ limit: '4mb' });
const defaultJsonParser = express.json({ limit: '2mb' });
app.use((req: Request, res: Response, next: NextFunction) => {
  if (req.path === '/api/uploads/dish-image') {
    uploadJsonParser(req, res, next);
  } else {
    defaultJsonParser(req, res, next);
  }
});

app.use('/api', rejectNoSqlInjection);
app.use('/api', createCsrfOriginGuard(trustedOrigins));

function parseBody<T>(schema: z.ZodType<T>, raw: unknown): T {
  const parsed = schema.safeParse(raw || {});
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    throw new ApiError(400, firstIssue?.message || 'Invalid request input.');
  }
  return parsed.data;
}

async function enforceIpAndAccountLimit(
  req: Request,
  scope: string,
  accountKey: string | undefined,
  ipLimit: number,
  accountLimit: number,
  windowMs = 60_000
): Promise<void> {
  const ipKey = extractClientKey(req.headers, req.ip);
  const ipRes = await enforceRateLimit(`${scope}:ip`, [ipKey], ipLimit, windowMs);
  if (!ipRes.allowed) {
    logSecurityEvent('warn', 'rate_limit.ip_exceeded', { scope, ipKey });
    throw new ApiError(
      429,
      `Too many requests from your network. Try again in ${ipRes.retryAfterSeconds}s.`
    );
  }
  if (accountKey) {
    const acctRes = await enforceRateLimit(
      `${scope}:acct`,
      [accountKey.toLowerCase()],
      accountLimit,
      windowMs
    );
    if (!acctRes.allowed) {
      logSecurityEvent('warn', 'rate_limit.account_exceeded', { scope, accountKey });
      throw new ApiError(
        429,
        `Too many attempts for this account. Try again in ${acctRes.retryAfterSeconds}s.`
      );
    }
  }
}

function requireLocalDemoApiAccess(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const demoExplicitlyEnabled = process.env.ALLOW_DEMO_ECOSYSTEM_API === 'true';

  if (IS_PRODUCTION && !demoExplicitlyEnabled) {
    res.status(403).json({
      error: 'Local demo ecosystem endpoints are disabled in production.',
    });
    return;
  }

  if (process.env.DEMO_API_SECRET?.trim()) {
    const provided =
      (req.headers['x-demo-token'] as string | undefined)?.trim() ||
      req.headers.authorization?.replace(/^Bearer\s+/i, '').trim() ||
      '';
    if (provided !== process.env.DEMO_API_SECRET.trim()) {
      res.status(401).json({ error: 'Unauthorized demo API access.' });
      return;
    }
  } else if (IS_PRODUCTION && !isLoopbackHost(req.headers.host)) {
    res.status(403).json({
      error: 'Non-loopback demo ecosystem access requires DEMO_API_SECRET.',
    });
    return;
  }

  const origin = req.headers.origin;
  if (origin && !trustedOrigins.has(origin)) {
    res.status(403).json({ error: 'Untrusted origin rejected for ecosystem endpoint.' });
    return;
  }

  next();
}

const wrapAsync =
  (fn: (req: AuthenticatedRequest, res: Response) => Promise<unknown>) =>
    (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      void fn(req, res).catch(next);
    };

// ---------- HEALTH & REALTIME STREAM ----------

app.get(
  '/api/health',
  wrapAsync(async (_req: Request, res: Response) => {
    const [redisHealth, swiggyMcp] = await Promise.all([
      checkRedisConnectionHealth(false),
      getSwiggyMcpStatus(false),
    ]);
    res.json({
      ok: true,
      geminiConfigured: isGeminiConfigured(),
      geminiModel: getGeminiModel(),
      mongoConfigured: isMongoConfigured(),
      mongoConnected: isMongoConnected(),
      redisConfigured: redisHealth.configured,
      redisConnected: redisHealth.connected,
      resendConfigured: isResendConfigured(),
      realtime: getRealtimeStatus(),
      authMode: 'JWT',
      authTokenStrategy: 'JWT_HTTPONLY_ROTATING',
      demoModeEnabled: isDemoServerAllowed(),
      demoLoginEnabled: isDemoLoginConfigured(),
      platformAdminDemoEnabled: isPlatformAdminDemoConfigured(),
      swiggyMcp,
    });
  })
);

app.get('/api/realtime/events', optionalAuth, (req: AuthenticatedRequest, res: Response) => {
  const campusId =
    typeof req.query.campusId === 'string'
      ? req.query.campusId
      : req.authUser?.campusId;
  registerRealtimeClient(req, res, campusId);
});

// ---------- AUTHENTICATION (JWT ACCESS + ROTATING REFRESH + OTP + RECOVERY) ----------

app.post(
  '/api/auth/register',
  wrapAsync(async (req, res) => {
    const input = parseBody(registerSchema, req.body);
    await enforceIpAndAccountLimit(req, 'auth:register', input.email, 15, 6);
    const user = await registerUserAccount(input);
    const verifyMeta = await requestEmailVerificationAction(user.id);
    const { accessToken } = await issueSessionTokens(res, user, req);
    res.status(201).json({
      token: accessToken,
      user,
      verificationToken: isDemoServerAllowed() ? verifyMeta.token : undefined,
    });
  })
);

app.post(
  '/api/auth/login',
  wrapAsync(async (req, res) => {
    const input = parseBody(loginSchema, req.body);
    await enforceIpAndAccountLimit(req, 'auth:login', input.email, 25, 10);
    const user = await loginUserWithEmail(input.email, input.password);
    const { accessToken } = await issueSessionTokens(res, user, req);
    logSecurityEvent('info', 'auth.login_success', { userId: user.id, role: user.role });
    res.json({ token: accessToken, user });
  })
);

app.post(
  '/api/auth/refresh',
  wrapAsync(async (req, res) => {
    await enforceIpAndAccountLimit(req, 'auth:refresh', undefined, 40, 40);
    const rotated = await rotateRefreshSession(req, res);
    if (!rotated) {
      throw new ApiError(401, 'Refresh session expired or revoked. Please sign in again.');
    }
    res.json({ ok: true, token: rotated.accessToken, user: rotated.user });
  })
);

app.post(
  '/api/auth/otp/send',
  wrapAsync(async (req, res) => {
    const input = parseBody(otpSendSchema, req.body);
    const clean = input.phone.replace(/\D/g, '').slice(-10);
    await enforceIpAndAccountLimit(req, 'auth:otp_send', clean, 12, 6);
    const allowDemoOtp = isDemoLoginConfigured() || isDemoServerAllowed();
    res.json({
      ok: true,
      phone: `+91${clean}`,
      demoOtp: allowDemoOtp ? '123456' : undefined,
      message: allowDemoOtp
        ? 'Demo OTP sent. Use 123456 to verify.'
        : 'OTP dispatch requested.',
    });
  })
);

app.post(
  '/api/auth/otp/verify',
  wrapAsync(async (req, res) => {
    const input = parseBody(otpVerifySchema, req.body);
    const clean = input.phone.replace(/\D/g, '').slice(-10);
    await enforceIpAndAccountLimit(req, 'auth:otp_verify', clean, 15, 8);
    if (!isDemoLoginConfigured() && !isDemoServerAllowed()) {
      throw new ApiError(501, 'Configure an SMS OTP provider for production OTP verification.');
    }
    if (input.otp !== '123456') {
      throw new ApiError(401, 'Invalid OTP code. Enter 123456 in demo mode.');
    }
    const user = await findOrCreatePhoneUser(input.phone, input.campusId);
    const { accessToken } = await issueSessionTokens(res, user, req);
    res.json({ token: accessToken, user });
  })
);

app.post(
  '/api/auth/forgot-password',
  wrapAsync(async (req, res) => {
    const input = parseBody(forgotPasswordSchema, req.body);
    await enforceIpAndAccountLimit(req, 'auth:forgot_password', input.email, 10, 5);
    const created = await createPasswordResetTokenAction(input.email);
    const allowDemoRecovery = isDemoLoginConfigured() || isDemoServerAllowed();
    if (created?.token) {
      const frontendOrigin = process.env.FRONTEND_URL?.trim() || 'http://localhost:3000';
      void sendTransactionalEmail({
        to: input.email,
        subject: 'Swiggy Student — Password Recovery Code',
        html: `<p>Use this recovery code on <a href="${frontendOrigin}">${frontendOrigin}</a> to reset your Swiggy Student password:</p><p><strong>${created.token}</strong></p><p>This code expires in 30 minutes.</p>`,
      });
    }
    if (allowDemoRecovery && created?.token) {
      const forwardedProto = req.headers['x-forwarded-proto'];
      const isHttps = Boolean(
        req.secure ||
          (typeof forwardedProto === 'string' && forwardedProto.toLowerCase().includes('https'))
      );
      res.cookie('swiggy_recovery_code', created.token, {
        httpOnly: true,
        sameSite: IS_PRODUCTION && isHttps ? 'none' : 'lax',
        secure: isHttps,
        maxAge: 30 * 60 * 1000,
        path: '/api/auth/reset-password',
      });
    }
    res.json({
      ok: true,
      message: `If an account exists for ${input.email}, recovery link generated cleanly.`,
      resetToken: allowDemoRecovery ? created?.token : undefined,
    });
  })
);

app.post(
  '/api/auth/reset-password',
  wrapAsync(async (req, res) => {
    const input = parseBody(resetPasswordSchema, req.body);
    await enforceIpAndAccountLimit(req, 'auth:reset_password', undefined, 10, 10);
    const cookieToken = parseCookies(req.headers.cookie).swiggy_recovery_code;
    const effectiveToken = input.resetToken || cookieToken;
    if (effectiveToken) {
      // Support both opaque single-use DB reset token and legacy JWT recovery token
      const jwtParsed = verifyRecoveryToken(effectiveToken);
      if (jwtParsed) {
        await updateUserPassword(jwtParsed.sub, input.newPassword);
      } else {
        await consumePasswordResetTokenAction(effectiveToken, input.newPassword);
      }
      res.clearCookie('swiggy_recovery_code', { path: '/api/auth/reset-password' });
      await revokeSessionFromRequest(req, res);
      res.json({ ok: true, message: 'Password updated cleanly. Please sign in.' });
      return;
    }
    await requireAuth(req as AuthenticatedRequest, res, async () => {
      const authReq = req as AuthenticatedRequest;
      await updateUserPassword(authReq.authUser!.id, input.newPassword);
      await revokeSessionFromRequest(req, res);
      res.json({ ok: true, message: 'Password updated cleanly.' });
    });
  })
);

app.post(
  '/api/auth/verify-email/request',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    await enforceIpAndAccountLimit(req, 'auth:verify_email_req', req.authUser!.id, 15, 6);
    const result = await requestEmailVerificationAction(req.authUser!.id);
    if (result.token) {
      const frontendOrigin = process.env.FRONTEND_URL?.trim() || 'http://localhost:3000';
      void sendTransactionalEmail({
        to: result.email,
        subject: 'Swiggy Student — Email Verification Code',
        html: `<p>Use this verification code on <a href="${frontendOrigin}">${frontendOrigin}</a> to verify your Swiggy Student account:</p><p><strong>${result.token}</strong></p>`,
      });
    }
    res.json({
      ok: true,
      message: `Verification token issued for ${result.email}.`,
      verificationToken: isDemoServerAllowed() ? result.token : undefined,
    });
  })
);

app.post(
  '/api/auth/verify-email',
  wrapAsync(async (req, res) => {
    const rawToken = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    if (!rawToken) throw new ApiError(400, 'Verification token is required.');
    await enforceIpAndAccountLimit(req, 'auth:verify_email', undefined, 20, 20);
    const user = await verifyEmailWithTokenAction(rawToken);
    res.json({ ok: true, user });
  })
);

app.post(
  '/api/auth/logout',
  wrapAsync(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    await revokeSessionFromRequest(req, res);
    logSecurityEvent('info', 'auth.logout_success', { ip: req.ip });
    res.json({ ok: true });
  })
);

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ user: sanitizePublicUser(req.authUser!) });
});

app.get(
  '/api/auth/session',
  optionalAuth,
  wrapAsync(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!req.authUser) {
      const catalog = await getPublicLandingCatalog();
      res.json({ authenticated: false, ecosystem: catalog });
      return;
    }
    const state = await getScopedWorkspaceState(req.authUser, isDemoServerAllowed());
    res.json({
      authenticated: true,
      user: sanitizePublicUser(req.authUser),
      ecosystem: state,
    });
  })
);

app.get(
  '/api/auth/demo-users',
  wrapAsync(async (req, res) => {
    await enforceIpAndAccountLimit(req, 'auth:demo_users', undefined, 60, 60);
    if (!isDemoLoginConfigured()) {
      res.status(403).json({ error: 'Demo accounts are disabled in production.' });
      return;
    }
    const users = await getDemoAccountsList();
    res.json({ users });
  })
);

app.post(
  '/api/auth/demo-login',
  requireLocalDemoApiAccess,
  wrapAsync(async (req, res) => {
    if (!isDemoServerAllowed()) {
      throw new ApiError(403, 'Demo login switcher is disabled in production mode.');
    }
    const userId = typeof req.body?.userId === 'string' ? req.body.userId.trim() : '';
    if (!userId) throw new ApiError(400, 'userId is required.');
    if (!SEEDED_DEMO_USER_IDS.has(userId)) {
      throw new ApiError(403, 'Only controlled seeded demo accounts are eligible for demo login.');
    }
    const workspaceUser = isMongoConnected()
      ? await resolveUserById(userId)
      : getLocalStoreSnapshot().users.find((u) => u.id === userId);
    if (!workspaceUser) throw new ApiError(404, 'Demo account not found.');
    const clean = sanitizePublicUser(workspaceUser);
    const { accessToken } = await issueSessionTokens(res, clean, req);
    res.json({ token: accessToken, user: clean });
  })
);

app.put(
  '/api/auth/profile',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(profileUpdateSchema, req.body);
    const updated = await updateOwnProfile(req.authUser!.id, input);
    res.json({ user: updated });
  })
);

app.post(
  '/api/auth/change-password',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(changePasswordSchema, req.body);
    await enforceIpAndAccountLimit(req, 'auth:change_password', req.authUser!.id, 15, 10);
    const updatedUser = await changeOwnPasswordAction(
      req.authUser!.id,
      input.currentPassword,
      input.newPassword
    );
    const { accessToken } = await issueSessionTokens(res, updatedUser, req);
    await recordAuditLog({
      actor: updatedUser,
      action: 'PASSWORD_CHANGED',
      targetType: 'USER',
      targetId: updatedUser.id,
      campusId: updatedUser.campusId,
      summary: `${updatedUser.email} updated account password from settings.`,
    });
    res.json({ ok: true, token: accessToken, user: updatedUser });
  })
);

app.get(
  '/api/auth/sessions',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const currentSid = getSessionIdFromRequest(req);
    const sessions = await listActiveUserSessions(req.authUser!.id, currentSid);
    res.json({ sessions });
  })
);

app.post(
  '/api/auth/sessions/revoke-all',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    await revokeAllUserSessions(req.authUser!.id);
    clearAuthCookie(res, req);
    await recordAuditLog({
      actor: req.authUser!,
      action: 'ALL_SESSIONS_REVOKED',
      targetType: 'USER',
      targetId: req.authUser!.id,
      campusId: req.authUser!.campusId,
      summary: `${req.authUser!.email} logged out from all active devices.`,
    });
    res.json({ ok: true });
  })
);

app.post(
  '/api/auth/delete-account-request',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(deleteAccountRequestSchema, req.body);
    await enforceIpAndAccountLimit(req, 'auth:delete_request', req.authUser!.id, 8, 5);
    const updatedUser = await requestAccountDeletionAction(req.authUser!, input.reason);
    res.json({ ok: true, user: updatedUser });
  })
);

// ---------- PUBLIC LANDING CATALOG & PROTECTED ROLE WORKSPACE ----------

app.get(
  '/api/catalog',
  wrapAsync(async (req, res) => {
    await enforceIpAndAccountLimit(req, 'catalog:read', undefined, 180, 180);
    const catalog = await getPublicLandingCatalog();
    res.json(catalog);
  })
);

app.get(
  '/api/workspace',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const state = await getScopedWorkspaceState(req.authUser!, isDemoServerAllowed());
    res.json({
      user: sanitizePublicUser(req.authUser!),
      ecosystem: state,
    });
  })
);

// ---------- FOOD DISCOVERY & ORDERS ----------

app.get(
  '/api/orders',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const orders = await getMyOrdersAction(req.authUser!);
    res.json({ orders });
  })
);

app.get(
  '/api/orders/:id',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const order = await getOrderByIdForActorAction(req.authUser!, String(req.params.id));
    res.json({ order });
  })
);

app.post(
  '/api/orders',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(placeOrderSchema, req.body);
    await enforceIpAndAccountLimit(req, 'orders:create', req.authUser!.id, 200, 60);
    const idemKey =
      (req.headers['idempotency-key'] as string | undefined) || input.idempotencyKey;
    const outcome = await withIdempotency('orders:create', req.authUser!.id, idemKey, async () => {
      const orders = await createOrdersFromCart(req.authUser!, {
        items: input.items,
        fulfilmentType: input.fulfilmentType,
        deliveryAddress: input.deliveryAddress,
        couponCode: input.couponCode,
        paymentMethod: input.paymentMethod,
        campusId: input.campusId,
        campusCraveCoordinated: input.campusCraveCoordinated,
        deliverySlotId: input.deliverySlotId,
      });
      return { status: 201, body: { orders } };
    });
    res.status(outcome.status).json(outcome.body);
  })
);

app.patch(
  '/api/orders/:id/status',
  requireAuth,
  requireRole('RESTAURANT_PARTNER', 'PLATFORM_ADMIN'),
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(orderStatusSchema, req.body);
    const order = await updateOrderStatusAction(req.authUser!, String(req.params.id), input.status);
    res.json({ order });
  })
);

app.post(
  '/api/orders/:id/cancel',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const order = await cancelOwnOrderAction(req.authUser!, String(req.params.id));
    res.json({ order });
  })
);

// ---------- CAMPUS CRAVE (FLAGSHIP) ----------

app.post(
  '/api/cravings',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(createCravingSchema, req.body);
    await enforceIpAndAccountLimit(req, 'crave:create', req.authUser!.id, 30, 20);
    const craving = await createCravingAction(req.authUser!, input);
    res.status(201).json({ craving });
  })
);

app.post(
  '/api/cravings/:id/join',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(joinCravingSchema, req.body);
    await enforceIpAndAccountLimit(req, 'crave:join', req.authUser!.id, 40, 25);
    const craving = await joinCravingAtomicAction(
      req.authUser!,
      String(req.params.id),
      input.quantity
    );
    res.json({ craving });
  })
);

app.post(
  '/api/cravings/:id/leave',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    await enforceIpAndAccountLimit(req, 'crave:leave', req.authUser!.id, 40, 25);
    const craving = await leaveCravingAtomicAction(req.authUser!, String(req.params.id));
    res.json({ craving });
  })
);

app.post(
  '/api/food-drops',
  requireAuth,
  requireRole('RESTAURANT_PARTNER', 'CAMPUS_ADMIN', 'PLATFORM_ADMIN'),
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(createFoodDropSchema, req.body);
    await enforceIpAndAccountLimit(req, 'crave:drop_create', req.authUser!.id, 30, 20);
    const drop = await createFoodDropAction(req.authUser!, {
      ...input,
      campusId: input.campusId || req.authUser!.campusId,
    });
    res.status(201).json({ drop });
  })
);

app.post(
  '/api/food-drops/:id/confirm',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(confirmFoodDropSchema, req.body);
    await enforceIpAndAccountLimit(req, 'crave:confirm', req.authUser!.id, 40, 25);
    const idemKey =
      (req.headers['idempotency-key'] as string | undefined) || input.idempotencyKey;
    const outcome = await withIdempotency(
      `crave:confirm:${String(req.params.id)}`,
      req.authUser!.id,
      idemKey,
      async () => {
        const result = await confirmFoodDropAtomicAction(
          req.authUser!,
          String(req.params.id),
          input.quantity,
          input.deliverySlotId
        );
        return { status: 200, body: result };
      }
    );
    res.status(outcome.status).json(outcome.body);
  })
);

// ---------- CAMPUS CRAVE SMART SLOTS & DELIVERY BATCHES ----------

app.get(
  '/api/campus-crave/slots',
  optionalAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const campusId = typeof req.query.campusId === 'string' ? req.query.campusId : undefined;
    const data = await getCampusCraveSlotsAction(req.authUser || null, campusId);
    res.json(data);
  })
);

app.get(
  '/api/campus-crave/batches',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const campusId = typeof req.query.campusId === 'string' ? req.query.campusId : undefined;
    const slotId = typeof req.query.deliverySlotId === 'string' ? req.query.deliverySlotId : undefined;
    const data = await getCampusCraveSlotsAction(req.authUser!, campusId);
    const filteredBatches = slotId
      ? data.batches.filter((b) => b.deliverySlotId === slotId)
      : data.batches;
    res.json({
      batches: filteredBatches,
      slots: data.slots,
      pricing: data.pricing,
    });
  })
);

app.patch(
  '/api/campus-crave/slots/:id',
  requireAuth,
  requireRole('CAMPUS_ADMIN', 'PLATFORM_ADMIN'),
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(updateDeliverySlotSchema, req.body);
    const slot = await updateDeliverySlotStatusAction(req.authUser!, String(req.params.id), input);
    res.json({ slot });
  })
);

app.post(
  '/api/food-drops/:id/expire',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    await enforceIpAndAccountLimit(req, 'crave:expire', req.authUser!.id, 30, 20);
    const drop = await expireFoodDropAtomicAction(String(req.params.id));
    res.json({ drop });
  })
);

app.patch(
  '/api/food-drops/:id/stage',
  requireAuth,
  requireRole('RESTAURANT_PARTNER', 'CAMPUS_ADMIN', 'PLATFORM_ADMIN'),
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(dropStageSchema, req.body);
    const drop = await advanceDropStageAction(req.authUser!, String(req.params.id), input.prepStage);
    res.json({ drop });
  })
);

// ---------- STUDENT PASS, REWARDS, COMMUNITY, BUDGET ----------

app.post(
  '/api/coupons',
  requireAuth,
  requireRole('RESTAURANT_PARTNER', 'CAMPUS_ADMIN', 'PLATFORM_ADMIN'),
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(createCouponSchema, req.body);
    await enforceIpAndAccountLimit(req, 'coupons:create', req.authUser!.id, 25, 15);
    const coupon = await createCouponAction(input);
    res.status(201).json({ coupon });
  })
);

app.post(
  '/api/rewards/redeem',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(redeemPointsSchema, req.body);
    await enforceIpAndAccountLimit(req, 'rewards:redeem', req.authUser!.id, 25, 15);
    const result = await redeemRewardPointsAtomicAction(
      req.authUser!,
      input.pointsCost,
      input.rewardTitle,
      input.discountValue,
      input.minOrderAmount
    );
    res.json(result);
  })
);

app.post(
  '/api/rewards/refer',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    await enforceIpAndAccountLimit(req, 'rewards:refer', req.authUser!.id, 20, 10);
    const rewardPoints = await referFriendBonusAction(req.authUser!);
    res.json({ rewardPoints });
  })
);

app.post(
  '/api/community/posts',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(communityPostSchema, req.body);
    const post = await createCommunityPostAction(req.authUser!, {
      ...input,
      campusId: input.campusId || req.authUser!.campusId,
    });
    res.status(201).json({ post });
  })
);

app.post(
  '/api/community/posts/:id/join',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const post = await joinCommunityPostAction(req.authUser!, String(req.params.id));
    res.json({ post });
  })
);

app.post(
  '/api/community/posts/:id/like',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const post = await toggleLikeCommunityPostAction(req.authUser!, String(req.params.id));
    res.json({ post });
  })
);

app.post(
  '/api/community/posts/:id/comments',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(communityCommentSchema, req.body);
    const post = await addCommunityCommentAction(req.authUser!, String(req.params.id), input.text);
    res.status(201).json({ post });
  })
);

app.post(
  '/api/community/posts/:id/report',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(reportContentSchema, req.body);
    const post = await reportCommunityPostAction(req.authUser!, String(req.params.id), input.reason);
    res.json({ post });
  })
);

app.post(
  '/api/community/posts/:id/group-items',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(groupCartItemSchema, req.body);
    const post = await addGroupCartItemAction(
      req.authUser!,
      String(req.params.id),
      input.menuItemId,
      input.quantity
    );
    res.status(201).json({ post });
  })
);

app.post(
  '/api/community/posts/:id/group-checkout',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    await enforceIpAndAccountLimit(req, 'community:group_checkout', req.authUser!.id, 20, 10);
    const result = await checkoutGroupOrderAction(req.authUser!, String(req.params.id));
    res.status(201).json(result);
  })
);

app.get(
  '/api/leaderboard',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const campusId =
      typeof req.query.campusId === 'string' && req.query.campusId.trim()
        ? req.query.campusId.trim()
        : req.authUser!.campusId;
    const leaders = await getCampusLeaderboardAction(campusId);
    res.json({ leaders });
  })
);

// ---------- VERIFIED FOOD RATINGS & REVIEWS ----------

app.post(
  '/api/reviews',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(createReviewSchema, req.body);
    await enforceIpAndAccountLimit(req, 'reviews:create', req.authUser!.id, 25, 15);
    const review = await createFoodReviewAction(req.authUser!, input);
    res.status(201).json({ review });
  })
);

app.patch(
  '/api/reviews/:id',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(updateReviewSchema, req.body);
    const review = await updateFoodReviewAction(req.authUser!, String(req.params.id), input);
    res.json({ review });
  })
);

app.post(
  '/api/reviews/:id/reply',
  requireAuth,
  requireRole('RESTAURANT_PARTNER', 'PLATFORM_ADMIN'),
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(replyReviewSchema, req.body);
    const review = await replyToFoodReviewAction(req.authUser!, String(req.params.id), input.reply);
    res.json({ review });
  })
);

app.post(
  '/api/reviews/:id/report',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(reportContentSchema, req.body);
    const review = await reportFoodReviewAction(req.authUser!, String(req.params.id), input.reason);
    res.json({ review });
  })
);

app.patch(
  '/api/reviews/:id/moderate',
  requireAuth,
  requireRole('CAMPUS_ADMIN', 'PLATFORM_ADMIN'),
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(moderateReviewSchema, req.body);
    const review = await moderateFoodReviewAction(req.authUser!, String(req.params.id), input.status);
    res.json({ review });
  })
);

app.delete(
  '/api/community/posts/:id',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    await deleteCommunityPostAction(req.authUser!, String(req.params.id));
    res.json({ ok: true });
  })
);

app.post(
  '/api/community/polls',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(communityPollSchema, req.body);
    const poll = await createCommunityPollAction(
      req.authUser!,
      input.question,
      input.options,
      input.campusId
    );
    res.status(201).json({ poll });
  })
);

app.post(
  '/api/community/polls/:id/vote',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(pollVoteSchema, req.body);
    const poll = await voteCommunityPollAction(
      req.authUser!,
      String(req.params.id),
      input.optionId
    );
    res.json({ poll });
  })
);

app.post(
  '/api/budget/expenses',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(budgetExpenseSchema, req.body);
    const expense = await createBudgetExpenseAction(req.authUser!, input);
    res.status(201).json({ expense });
  })
);

app.delete(
  '/api/budget/expenses/:id',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    await deleteBudgetExpenseAction(req.authUser!, String(req.params.id));
    res.json({ ok: true });
  })
);

// ---------- PARTNER MENU, RESTAURANT, MEDIA UPLOAD, ADMIN & SUPPORT ----------

app.post(
  '/api/menu-items',
  requireAuth,
  requireRole('RESTAURANT_PARTNER', 'PLATFORM_ADMIN'),
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(menuItemSchema, req.body);
    const item = await upsertMenuItemAction(
      req.authUser!,
      input as Omit<MenuItem, 'id'> & { id?: string }
    );
    res.status(201).json({ item });
  })
);

app.put(
  '/api/menu-items/:id',
  requireAuth,
  requireRole('RESTAURANT_PARTNER', 'PLATFORM_ADMIN'),
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(menuItemSchema, req.body);
    const item = await upsertMenuItemAction(req.authUser!, {
      ...(input as Omit<MenuItem, 'id'>),
      id: String(req.params.id),
    });
    res.json({ item });
  })
);

app.delete(
  '/api/menu-items/:id',
  requireAuth,
  requireRole('RESTAURANT_PARTNER', 'PLATFORM_ADMIN'),
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    await deleteMenuItemAction(req.authUser!, String(req.params.id));
    res.json({ ok: true });
  })
);

app.post(
  '/api/uploads/dish-image',
  requireAuth,
  requireRole('STUDENT', 'RESTAURANT_PARTNER', 'CAMPUS_ADMIN', 'PLATFORM_ADMIN'),
  wrapAsync(async (req, res) => {
    const input = parseBody(dishImageUploadSchema, req.body);
    res.json({ url: input.dataUrl });
  })
);

app.post(
  '/api/restaurants',
  requireAuth,
  requireRole('RESTAURANT_PARTNER', 'PLATFORM_ADMIN'),
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(restaurantOnboardSchema, req.body);
    const restaurant = await onboardRestaurantAction(
      req.authUser!,
      input as Omit<Restaurant, 'id' | 'approved' | 'rating' | 'reviewCount'>
    );
    res.status(201).json({ restaurant });
  })
);

app.patch(
  '/api/restaurants/:id',
  requireAuth,
  requireRole('RESTAURANT_PARTNER', 'PLATFORM_ADMIN'),
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(restaurantUpdateSchema, req.body);
    const restaurant = await updateRestaurantProfileAction(
      req.authUser!,
      String(req.params.id),
      input
    );
    res.json({ restaurant });
  })
);

app.patch(
  '/api/restaurants/:id/approve',
  requireAuth,
  requireRole('PLATFORM_ADMIN'),
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const restaurant = await toggleRestaurantApprovalAction(String(req.params.id), req.authUser!);
    res.json({ restaurant });
  })
);

app.patch(
  '/api/admin/students/:id/verify',
  requireAuth,
  requireRole('CAMPUS_ADMIN', 'PLATFORM_ADMIN'),
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const { status } = (req.body || {}) as { status?: 'SIMULATED_VERIFIED' | 'PENDING' };
    if (status && status !== 'SIMULATED_VERIFIED' && status !== 'PENDING') {
      throw new ApiError(400, 'Invalid student verification status.');
    }
    const user = await toggleStudentVerificationAction(
      req.authUser!,
      String(req.params.id),
      status
    );
    res.json({ user });
  })
);

app.post(
  '/api/admin/users',
  requireAuth,
  requireRole('PLATFORM_ADMIN'),
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(adminCreateUserSchema, req.body);
    const user = await createUserByAdminAction(req.authUser!, input);
    res.status(201).json({ user });
  })
);

app.get(
  '/api/admin/audit-logs',
  requireAuth,
  requireRole('CAMPUS_ADMIN', 'PLATFORM_ADMIN'),
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const auditLogs = await getAuditLogsForActor(req.authUser!);
    res.json({ auditLogs });
  })
);

app.patch(
  '/api/admin/users/:id/role',
  requireAuth,
  requireRole('PLATFORM_ADMIN'),
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const { role } = (req.body || {}) as { role?: import('./src/types/swiggy.ts').UserRole };
    if (!role || !['STUDENT', 'RESTAURANT_PARTNER', 'CAMPUS_ADMIN', 'PLATFORM_ADMIN'].includes(role)) {
      throw new ApiError(400, 'Valid role is required.');
    }
    const user = await updateUserRoleAdminAction(String(req.params.id), role, req.authUser!);
    res.json({ user });
  })
);

app.post(
  '/api/campuses',
  requireAuth,
  requireRole('PLATFORM_ADMIN'),
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(campusSchema, req.body);
    const campus = await createCampusAction(input);
    await recordAuditLog({
      actor: req.authUser!,
      action: 'CAMPUS_CREATED',
      targetType: 'CAMPUS',
      targetId: campus.id,
      campusId: campus.id,
      summary: `Created campus ${campus.collegeName} (${campus.campusName})`,
    });
    res.status(201).json({ campus });
  })
);

app.patch(
  '/api/campuses/:id/locations',
  requireAuth,
  requireRole('CAMPUS_ADMIN', 'PLATFORM_ADMIN'),
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(campusLocationSchema, req.body);
    if (req.authUser!.role === 'CAMPUS_ADMIN' && String(req.params.id) !== req.authUser!.campusId) {
      throw new ApiError(403, 'Campus Admins can only edit locations on their assigned campus.');
    }
    const campus = await addCampusLocationAction(String(req.params.id), input.field, input.name);
    await recordAuditLog({
      actor: req.authUser!,
      action: 'CAMPUS_LOCATION_ADDED',
      targetType: 'CAMPUS',
      targetId: campus.id,
      campusId: campus.id,
      summary: `Added ${input.field === 'hostels' ? 'hostel' : 'pickup hub'} "${input.name}"`,
    });
    res.json({ campus });
  })
);

app.post(
  '/api/campaigns',
  requireAuth,
  requireRole('PLATFORM_ADMIN'),
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(campaignSchema, req.body);
    const campaign = await createCampaignAction(input);
    await recordAuditLog({
      actor: req.authUser!,
      action: 'CAMPAIGN_CREATED',
      targetType: 'CAMPAIGN',
      targetId: campaign.id,
      campusId: campaign.campusId,
      summary: `Launched campaign "${campaign.title}"`,
    });
    res.status(201).json({ campaign });
  })
);

app.patch(
  '/api/campaigns/:id/toggle',
  requireAuth,
  requireRole('PLATFORM_ADMIN'),
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const campaign = await toggleCampaignAction(String(req.params.id));
    await recordAuditLog({
      actor: req.authUser!,
      action: 'CAMPAIGN_TOGGLED',
      targetType: 'CAMPAIGN',
      targetId: campaign.id,
      campusId: campaign.campusId,
      summary: `Campaign "${campaign.title}" -> ${campaign.status}`,
    });
    res.json({ campaign });
  })
);

app.post(
  '/api/support-tickets',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const input = parseBody(supportTicketSchema, req.body);
    const ticket = await createSupportTicketAction(req.authUser!, input);
    res.status(201).json({ ticket });
  })
);

app.patch(
  '/api/support-tickets/:id/toggle',
  requireAuth,
  requireRole('CAMPUS_ADMIN', 'PLATFORM_ADMIN'),
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    const ticket = await toggleSupportTicketAction(req.authUser!, String(req.params.id));
    res.json({ ticket });
  })
);

app.post(
  '/api/notifications/read-all',
  requireAuth,
  wrapAsync(async (req: AuthenticatedRequest, res) => {
    await markNotificationsReadAction(req.authUser!);
    res.json({ ok: true });
  })
);

// ---------- OFFICIAL SWIGGY MCP & GEMINI AI ROUTES ----------

app.get(
  '/api/mcp/status',
  wrapAsync(async (req: Request, res: Response) => {
    const verify = req.query.verify === 'true';
    res.json(await getSwiggyMcpStatus(verify));
  })
);

app.post(
  '/api/mcp/call',
  wrapAsync(async (req, res) => {
    await enforceIpAndAccountLimit(req, 'mcp:call', undefined, 40, 40);
    const { vertical = 'food', action = 'list', toolName = '', args = {} } = (req.body || {}) as {
      vertical?: SwiggyMcpVertical;
      action?: 'list' | 'call';
      toolName?: string;
      args?: Record<string, unknown>;
    };

    if (vertical !== 'food' && vertical !== 'dineout') {
      throw new ApiError(400, 'Invalid vertical. Expected "food" or "dineout".');
    }

    const result =
      action === 'call'
        ? await callSwiggyMcpTool(vertical, toolName, args)
        : await listSwiggyMcpTools(vertical);

    res.status(result.ok ? 200 : result.configured ? 502 : 503).json(result);
  })
);

app.post(
  '/api/ai/chat',
  wrapAsync(async (req, res) => {
    await enforceIpAndAccountLimit(req, 'ai:chat', undefined, 30, 30);
    const input = parseBody(aiChatSchema, req.body);

    const localSnapshot = getLocalStoreSnapshot();
    const result = await generateAiFoodRecommendation({
      message: input.message,
      campusId: input.campusId,
      dietaryPreference: input.dietaryPreference,
      weeklyRemainingBudget: input.weeklyRemainingBudget,
      fallbackMenu: localSnapshot.menuItems,
      fallbackDrops: localSnapshot.foodDrops,
      fallbackRestaurants: localSnapshot.restaurants,
    });

    res.json(result);
  })
);

// ---------- LOCAL DEMO ECOSYSTEM RESET & SYNC (DEV / TEST ONLY) ----------

app.get('/api/ecosystem', requireLocalDemoApiAccess, (_req: Request, res: Response) => {
  res.json(getLocalStoreSnapshot());
});

app.post(
  '/api/ecosystem/reset',
  requireLocalDemoApiAccess,
  optionalAuth,
  wrapAsync(async (req: AuthenticatedRequest, res: Response) => {
    if (req.authUser && req.authUser.role !== 'PLATFORM_ADMIN') {
      throw new ApiError(403, 'Only Platform Admins can reset the demo ecosystem.');
    }
    await clearRateLimitBuckets();
    clearLocalRefreshTokens();
    if (isMongoConnected()) {
      await resetMongoDevEcosystem();
    }
    res.json(resetLocalStore());
  })
);

app.put('/api/ecosystem', requireLocalDemoApiAccess, (req: Request, res: Response) => {
  const body = req.body as Partial<EcosystemState> | undefined;
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body) ||
    !Array.isArray(body.cravings) ||
    !Array.isArray(body.foodDrops)
  ) {
    return res.status(400).json({ error: 'Invalid ecosystem payload' });
  }

  const current = getLocalStoreSnapshot();
  replaceLocalStore({
    campuses: Array.isArray(body.campuses) ? body.campuses : current.campuses,
    users: Array.isArray(body.users) ? body.users : current.users,
    restaurants: Array.isArray(body.restaurants) ? body.restaurants : current.restaurants,
    menuItems: Array.isArray(body.menuItems) ? body.menuItems : current.menuItems,
    cravings: body.cravings,
    foodDrops: body.foodDrops,
    orders: Array.isArray(body.orders) ? body.orders : current.orders,
    coupons: Array.isArray(body.coupons) ? body.coupons : current.coupons,
    communityPosts: Array.isArray(body.communityPosts) ? body.communityPosts : current.communityPosts,
    communityPolls: Array.isArray(body.communityPolls) ? body.communityPolls : current.communityPolls,
    notifications: Array.isArray(body.notifications) ? body.notifications : current.notifications,
    manualExpenses: Array.isArray(body.manualExpenses) ? body.manualExpenses : current.manualExpenses,
    campaigns: Array.isArray(body.campaigns) ? body.campaigns : current.campaigns,
    supportTickets: Array.isArray(body.supportTickets) ? body.supportTickets : current.supportTickets,
  });
  return res.json({ ok: true });
});

// Centralized JSON API Error Handler (with redacted structured logging)
app.use(
  (
    err: unknown,
    req: Request,
    res: Response,
    _next: NextFunction
  ) => {
    if (err instanceof ApiError) {
      if (err.status >= 401 && err.status <= 403) {
        logSecurityEvent('warn', 'api.access_denied', {
          path: req.path,
          method: req.method,
          status: err.status,
        });
      }
      res.status(err.status).json({ error: err.message });
      return;
    }
    logSecurityEvent('error', 'api.unhandled_error', {
      path: req.path,
      method: req.method,
      message: err instanceof Error ? err.message : 'Unknown error',
    });
    res.status(500).json({
      error: IS_PRODUCTION
        ? 'Internal server error'
        : err instanceof Error
          ? err.message
          : 'Internal server error',
    });
  }
);

function listenWithFallback(
  httpServer: http.Server,
  startPort: number,
  maxAttempts = 10
): Promise<number> {
  return new Promise((resolve, reject) => {
    let currentPort = startPort;
    let attempts = 0;

    const tryListen = () => {
      attempts += 1;
      const onError = (err: NodeJS.ErrnoException) => {
        if (err.code === 'EADDRINUSE' && attempts < maxAttempts) {
          console.warn(`Port ${currentPort} is in use; trying port ${currentPort + 1}...`);
          currentPort += 1;
          tryListen();
        } else {
          reject(err);
        }
      };

      httpServer.once('error', onError);
      httpServer.listen(currentPort, '0.0.0.0', () => {
        httpServer.removeListener('error', onError);
        resolve(currentPort);
      });
    };

    tryListen();
  });
}

function validateBackendEnv(): void {
  const jwtFlags = hasConfiguredJwtSecrets();
  const warnings: string[] = [];

  if (!process.env.FRONTEND_URL?.trim()) {
    warnings.push('FRONTEND_URL is unset (defaulting dev CORS to http://localhost:3000).');
  }
  if (!jwtFlags.access || !jwtFlags.refresh) {
    warnings.push(
      IS_PRODUCTION
        ? 'SECURITY WARNING: JWT_ACCESS_SECRET / JWT_REFRESH_SECRET not set in production; using ephemeral runtime fallback secrets.'
        : 'JWT_ACCESS_SECRET / JWT_REFRESH_SECRET not set; using ephemeral development signing secrets.'
    );
  }
  if (!isMongoConfigured()) {
    warnings.push('MONGODB_URI is unset/placeholder; running in Persistent Local Demo fallback.');
  }
  if (!isGeminiConfigured()) {
    warnings.push('GEMINI_API_KEY is unset; AI Buddy will use catalog-grounded rule fallback.');
  }
  if (!isRedisConfigured()) {
    warnings.push('REDIS_URL is unset; using in-memory rate-limit buckets.');
  }
  if (!isResendConfigured()) {
    warnings.push('RESEND_API_KEY is unset; transactional emails are disabled.');
  }

  console.log(
    JSON.stringify({
      event: 'backend.env_check',
      nodeEnv: process.env.NODE_ENV || 'development',
      port: BASE_PORT,
      mongoConfigured: isMongoConfigured(),
      geminiConfigured: isGeminiConfigured(),
      redisConfigured: isRedisConfigured(),
      resendConfigured: isResendConfigured(),
      jwtAccessConfigured: jwtFlags.access,
      jwtRefreshConfigured: jwtFlags.refresh,
    })
  );
  for (const w of warnings) {
    console.warn(`[env] ${w}`);
  }
}

async function startServer() {
  validateBackendEnv();
  refreshLocalDemoPasswords();
  await connectMongoIfConfigured();

  app.get('/', (_req: Request, res: Response) => {
    res.json({
      service: 'Swiggy Student Backend API',
      ok: true,
      health: '/api/health',
      frontendUrl: process.env.FRONTEND_URL?.trim() || 'http://localhost:3000',
    });
  });

  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  const httpServer = http.createServer(app);
  const boundPort = await listenWithFallback(httpServer, BASE_PORT);
  console.log(`Swiggy Student backend API running at http://localhost:${boundPort}`);

  const shutdown = () => {
    httpServer.close(() => {
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

void startServer();
