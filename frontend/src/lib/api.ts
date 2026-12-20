import type {
  AuditLogEntry,
  BudgetExpense,
  Campaign,
  Campus,
  CampusCravePricingConfig,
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
  MenuItem,
  Order,
  Restaurant,
  SupportTicket,
} from '../types/swiggy.ts';

const LEGACY_JWT_KEY = 'swiggy_student_jwt_token_v1';
let memoryAccessToken: string | null = null;

export function getApiBaseUrl(): string {
  const configured = (
    (import.meta.env.VITE_API_URL as string | undefined) ||
    (import.meta.env.VITE_API_BASE_URL as string | undefined)
  )?.trim();
  if (!configured) return '';
  return configured.replace(/\/+$/, '').replace(/\/api$/i, '');
}

export function buildApiUrl(path: string): string {
  const base = getApiBaseUrl();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${base}${normalizedPath}`;
}

/**
 * Auth tokens are NEVER stored in browser localStorage or sessionStorage (XSS protection).
 * Primary persistence uses HttpOnly SameSite cookies; an in-memory Bearer token supports
 * strict cross-origin browsers where third-party cookies are blocked.
 */
export function getStoredJwtToken(): string | null {
  try {
    localStorage.removeItem(LEGACY_JWT_KEY);
  } catch {
    // Ignore storage access errors
  }
  return memoryAccessToken;
}

export function setStoredJwtToken(token: string | null): void {
  memoryAccessToken = token && token.trim() ? token.trim() : null;
  try {
    localStorage.removeItem(LEGACY_JWT_KEY);
  } catch {
    // Ignore storage access errors
  }
}

export interface ApiResponse<T> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
}

let refreshInFlight: Promise<boolean> | null = null;

async function attemptCookieRefresh(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const res = await fetch(buildApiUrl('/api/auth/refresh'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!res.ok) {
        memoryAccessToken = null;
        return false;
      }
      try {
        const data = (await res.json()) as { token?: string };
        if (typeof data?.token === 'string' && data.token.trim()) {
          memoryAccessToken = data.token.trim();
        }
      } catch {
        // Cookie refresh succeeded even without JSON body
      }
      return true;
    } catch {
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  allowRefreshRetry = true
): Promise<ApiResponse<T>> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (!headers.has('Authorization') && memoryAccessToken) {
    headers.set('Authorization', `Bearer ${memoryAccessToken}`);
  }

  try {
    const res = await fetch(buildApiUrl(path), {
      ...options,
      headers,
      credentials: 'include',
    });

    const isAuthMutation =
      path.startsWith('/api/auth/login') ||
      path.startsWith('/api/auth/register') ||
      path.startsWith('/api/auth/refresh') ||
      path.startsWith('/api/auth/logout') ||
      path.startsWith('/api/auth/change-password') ||
      path.startsWith('/api/auth/otp/') ||
      path.startsWith('/api/auth/demo-login');

    if (res.status === 401 && allowRefreshRetry && !isAuthMutation) {
      const refreshed = await attemptCookieRefresh();
      if (refreshed) {
        return apiRequest<T>(path, options, false);
      }
    }

    const text = await res.text();
    let parsed: Record<string, unknown> | undefined;
    if (text) {
      try {
        parsed = JSON.parse(text) as Record<string, unknown>;
      } catch {
        // Non-JSON error body
      }
    }
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error:
          (typeof parsed?.error === 'string' && parsed.error) ||
          `Request failed (${res.status})`,
      };
    }
    return { ok: true, status: res.status, data: parsed as T };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? err.message : 'Network error reaching Swiggy Student API.',
    };
  }
}

export interface McpVerticalStatus {
  endpoint: string;
  configured: boolean;
  authenticated: boolean;
  statusText: string;
  verifiedAt?: string;
}

export interface McpStatusPayload {
  food: McpVerticalStatus;
  dineout: McpVerticalStatus;
  authType: 'OAUTH_2_1_PKCE';
  docsUrl: string;
  oauthDiscoveryUrl: string;
  clientConfigured: boolean;
}

export interface ActiveSessionSummary {
  id: string;
  sessionTag: string;
  createdAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface BackendHealth {
  ok: boolean;
  geminiConfigured: boolean;
  geminiModel: string;
  mongoConfigured: boolean;
  mongoConnected: boolean;
  redisConfigured: boolean;
  redisConnected: boolean;
  resendConfigured?: boolean;
  realtime?: { transport: 'SSE'; activeClients: number };
  authMode: 'JWT';
  demoModeEnabled: boolean;
  demoLoginEnabled?: boolean;
  platformAdminDemoEnabled?: boolean;
  swiggyMcp?: McpStatusPayload;
}

export const apiClient = {
  getHealth: () => apiRequest<BackendHealth>('/api/health'),
  getCatalog: () => apiRequest<EcosystemState>('/api/catalog'),
  getSession: () =>
    apiRequest<{ authenticated: boolean; user?: DemoUser; ecosystem: EcosystemState }>(
      '/api/auth/session'
    ),
  getDemoUsers: () => apiRequest<{ users: DemoUser[] }>('/api/auth/demo-users'),
  getWorkspace: () =>
    apiRequest<{ user: DemoUser; ecosystem: EcosystemState }>('/api/workspace'),
  getMe: () => apiRequest<{ user: DemoUser }>('/api/auth/me'),
  register: (payload: {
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
  }) =>
    apiRequest<{ token: string; user: DemoUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: { email: string; password: string }) =>
    apiRequest<{ token: string; user: DemoUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  sendOtp: (phone: string) =>
    apiRequest<{ ok: boolean; demoOtp?: string; message?: string }>('/api/auth/otp/send', {
      method: 'POST',
      body: JSON.stringify({ phone }),
    }),
  verifyOtp: (phone: string, otp: string, campusId?: string) =>
    apiRequest<{ token: string; user: DemoUser }>('/api/auth/otp/verify', {
      method: 'POST',
      body: JSON.stringify({ phone, otp, campusId }),
    }),
  forgotPassword: (email: string) =>
    apiRequest<{ ok: boolean; message: string; resetToken?: string }>(
      '/api/auth/forgot-password',
      {
        method: 'POST',
        body: JSON.stringify({ email }),
      }
    ),
  resetPassword: (payload: { resetToken?: string; newPassword: string }) =>
    apiRequest<{ ok: boolean; message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: async () => {
    const res = await apiRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }, false);
    if (res.ok) {
      memoryAccessToken = null;
    }
    return res;
  },
  verifyEmailRequest: () =>
    apiRequest<{ ok: boolean; message: string; verificationToken?: string }>(
      '/api/auth/verify-email/request',
      { method: 'POST' }
    ),
  verifyEmail: (token: string) =>
    apiRequest<{ ok: boolean; user: DemoUser }>('/api/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    }),
  getAuditLogs: () => apiRequest<{ auditLogs: AuditLogEntry[] }>('/api/admin/audit-logs'),
  createAdminUser: (payload: {
    name: string;
    email: string;
    password: string;
    role: DemoUser['role'];
    campusId: string;
    restaurantId?: string;
  }) =>
    apiRequest<{ user: DemoUser }>('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  demoLogin: (userId: string) =>
    apiRequest<{ token: string; user: DemoUser }>('/api/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ userId }),
    }),
  updateProfile: (patch: Partial<DemoUser>) =>
    apiRequest<{ user: DemoUser }>('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),
  changePassword: (currentPassword: string, newPassword: string) =>
    apiRequest<{ ok: boolean; token: string; user: DemoUser }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  getActiveSessions: () =>
    apiRequest<{ sessions: ActiveSessionSummary[] }>('/api/auth/sessions'),
  revokeAllSessions: () =>
    apiRequest<{ ok: boolean }>('/api/auth/sessions/revoke-all', { method: 'POST' }, false),
  requestAccountDeletion: (confirmText: 'DELETE', reason?: string) =>
    apiRequest<{ ok: boolean; user: DemoUser }>('/api/auth/delete-account-request', {
      method: 'POST',
      body: JSON.stringify({ confirmText, reason }),
    }),
  getMcpStatus: (verify = false) =>
    apiRequest<McpStatusPayload>(verify ? '/api/mcp/status?verify=true' : '/api/mcp/status'),
  getOrders: () => apiRequest<{ orders: Order[] }>('/api/orders'),
  getOrderById: (orderId: string) =>
    apiRequest<{ order: Order }>(`/api/orders/${encodeURIComponent(orderId)}`),
  placeOrder: (payload: {
    items: { menuItemId: string; quantity: number; selectedAddonIds?: string[] }[];
    fulfilmentType: 'DELIVERY' | 'PICKUP';
    deliveryAddress: string;
    couponCode?: string;
    paymentMethod?: 'UPI_DEMO' | 'STUDENT_WALLET' | 'PAY_AT_PICKUP';
    campusId?: string;
    campusCraveCoordinated?: boolean;
    deliverySlotId?: string;
  }) =>
    apiRequest<{ orders: Order[] }>('/api/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateOrderStatus: (orderId: string, status: Order['status']) =>
    apiRequest<{ order: Order }>(`/api/orders/${encodeURIComponent(orderId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  cancelOrder: (orderId: string) =>
    apiRequest<{ order: Order }>(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: 'POST',
    }),
  createCraving: (payload: {
    dishName: string;
    category: string;
    maxBudget: number;
    preferredTime: string;
    campusId?: string;
  }) =>
    apiRequest<{ craving: Craving }>('/api/cravings', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  joinCraving: (cravingId: string, quantity = 1) =>
    apiRequest<{ craving: Craving }>(`/api/cravings/${encodeURIComponent(cravingId)}/join`, {
      method: 'POST',
      body: JSON.stringify({ quantity }),
    }),
  leaveCraving: (cravingId: string) =>
    apiRequest<{ craving: Craving }>(`/api/cravings/${encodeURIComponent(cravingId)}/leave`, {
      method: 'POST',
    }),
  createFoodDrop: (payload: Record<string, unknown>) =>
    apiRequest<{ drop: FoodDrop }>('/api/food-drops', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  confirmFoodDrop: (dropId: string, quantity = 1, deliverySlotId?: string) =>
    apiRequest<{ drop: FoodDrop; justActivated: boolean; order?: Order }>(
      `/api/food-drops/${encodeURIComponent(dropId)}/confirm`,
      {
        method: 'POST',
        body: JSON.stringify({ quantity, deliverySlotId }),
      }
    ),
  getCampusCraveSlots: (campusId?: string) =>
    apiRequest<{
      slots: DeliverySlot[];
      batches: DeliveryBatch[];
      pricing: CampusCravePricingConfig;
    }>(
      `/api/campus-crave/slots${campusId ? `?campusId=${encodeURIComponent(campusId)}` : ''}`
    ),
  getCampusCraveBatches: (campusId?: string, deliverySlotId?: string) => {
    const params = new URLSearchParams();
    if (campusId) params.set('campusId', campusId);
    if (deliverySlotId) params.set('deliverySlotId', deliverySlotId);
    const qs = params.toString();
    return apiRequest<{
      batches: DeliveryBatch[];
      slots: DeliverySlot[];
      pricing: CampusCravePricingConfig;
    }>(`/api/campus-crave/batches${qs ? `?${qs}` : ''}`);
  },
  updateDeliverySlot: (
    slotId: string,
    patch: { isAvailable?: boolean; expiresAt?: string | null }
  ) =>
    apiRequest<{ slot: DeliverySlot }>(
      `/api/campus-crave/slots/${encodeURIComponent(slotId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }
    ),
  expireFoodDrop: (dropId: string) =>
    apiRequest<{ drop: FoodDrop }>(`/api/food-drops/${encodeURIComponent(dropId)}/expire`, {
      method: 'POST',
    }),
  advanceDropStage: (dropId: string, prepStage: NonNullable<FoodDrop['prepStage']>) =>
    apiRequest<{ drop: FoodDrop }>(`/api/food-drops/${encodeURIComponent(dropId)}/stage`, {
      method: 'PATCH',
      body: JSON.stringify({ prepStage }),
    }),
  createCoupon: (coupon: Omit<Coupon, 'id' | 'usedCount'>) =>
    apiRequest<{ coupon: Coupon }>('/api/coupons', {
      method: 'POST',
      body: JSON.stringify(coupon),
    }),
  redeemPoints: (
    pointsCost: number,
    rewardTitle: string,
    discountValue?: number,
    minOrderAmount?: number
  ) =>
    apiRequest<{ coupon: Coupon; remainingPoints: number }>('/api/rewards/redeem', {
      method: 'POST',
      body: JSON.stringify({ pointsCost, rewardTitle, discountValue, minOrderAmount }),
    }),
  referFriend: () =>
    apiRequest<{ rewardPoints: number }>('/api/rewards/refer', { method: 'POST' }),
  createCommunityPost: (
    post: Omit<CommunityPost, 'id' | 'authorId' | 'authorName' | 'createdAt' | 'memberCount' | 'joinedUserIds'>
  ) =>
    apiRequest<{ post: CommunityPost }>('/api/community/posts', {
      method: 'POST',
      body: JSON.stringify(post),
    }),
  joinCommunityPost: (postId: string) =>
    apiRequest<{ post: CommunityPost }>(
      `/api/community/posts/${encodeURIComponent(postId)}/join`,
      { method: 'POST' }
    ),
  likeCommunityPost: (postId: string) =>
    apiRequest<{ post: CommunityPost }>(
      `/api/community/posts/${encodeURIComponent(postId)}/like`,
      { method: 'POST' }
    ),
  commentCommunityPost: (postId: string, text: string) =>
    apiRequest<{ post: CommunityPost }>(
      `/api/community/posts/${encodeURIComponent(postId)}/comments`,
      { method: 'POST', body: JSON.stringify({ text }) }
    ),
  reportCommunityPost: (postId: string, reason: string) =>
    apiRequest<{ post: CommunityPost }>(
      `/api/community/posts/${encodeURIComponent(postId)}/report`,
      { method: 'POST', body: JSON.stringify({ reason }) }
    ),
  addGroupCartItem: (postId: string, menuItemId: string, quantity = 1) =>
    apiRequest<{ post: CommunityPost }>(
      `/api/community/posts/${encodeURIComponent(postId)}/group-items`,
      { method: 'POST', body: JSON.stringify({ menuItemId, quantity }) }
    ),
  checkoutGroupOrder: (postId: string) =>
    apiRequest<{ post: CommunityPost; orders: Order[] }>(
      `/api/community/posts/${encodeURIComponent(postId)}/group-checkout`,
      { method: 'POST' }
    ),
  getLeaderboard: (campusId: string) =>
    apiRequest<{
      leaders: Array<{
        id: string;
        name: string;
        rewardPoints: number;
        verificationStatus: string;
        reviewCount: number;
      }>;
    }>(`/api/leaderboard?campusId=${encodeURIComponent(campusId)}`),
  createReview: (payload: {
    orderId: string;
    menuItemId: string;
    rating: number;
    restaurantRating?: number;
    comment: string;
    photoUrl?: string;
  }) =>
    apiRequest<{ review: FoodReview }>('/api/reviews', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateReview: (
    reviewId: string,
    payload: { rating: number; restaurantRating?: number; comment: string; photoUrl?: string }
  ) =>
    apiRequest<{ review: FoodReview }>(`/api/reviews/${encodeURIComponent(reviewId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  replyReview: (reviewId: string, reply: string) =>
    apiRequest<{ review: FoodReview }>(`/api/reviews/${encodeURIComponent(reviewId)}/reply`, {
      method: 'POST',
      body: JSON.stringify({ reply }),
    }),
  reportReview: (reviewId: string, reason: string) =>
    apiRequest<{ review: FoodReview }>(`/api/reviews/${encodeURIComponent(reviewId)}/report`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  moderateReview: (reviewId: string, status: 'VISIBLE' | 'HIDDEN') =>
    apiRequest<{ review: FoodReview }>(`/api/reviews/${encodeURIComponent(reviewId)}/moderate`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  deleteCommunityPost: (postId: string) =>
    apiRequest<{ ok: boolean }>(`/api/community/posts/${encodeURIComponent(postId)}`, {
      method: 'DELETE',
    }),
  createPoll: (question: string, options: string[], campusId?: string) =>
    apiRequest<{ poll: CommunityPoll }>('/api/community/polls', {
      method: 'POST',
      body: JSON.stringify({ question, options, campusId }),
    }),
  votePoll: (pollId: string, optionId: string) =>
    apiRequest<{ poll: CommunityPoll }>(`/api/community/polls/${encodeURIComponent(pollId)}/vote`, {
      method: 'POST',
      body: JSON.stringify({ optionId }),
    }),
  addBudgetExpense: (input: { title: string; amount: number; category: string }) =>
    apiRequest<{ expense: BudgetExpense }>('/api/budget/expenses', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  deleteBudgetExpense: (expenseId: string) =>
    apiRequest<{ ok: boolean }>(`/api/budget/expenses/${encodeURIComponent(expenseId)}`, {
      method: 'DELETE',
    }),
  upsertMenuItem: (item: Omit<MenuItem, 'id'> & { id?: string }) =>
    apiRequest<{ item: MenuItem }>(
      item.id ? `/api/menu-items/${encodeURIComponent(item.id)}` : '/api/menu-items',
      {
        method: item.id ? 'PUT' : 'POST',
        body: JSON.stringify(item),
      }
    ),
  deleteMenuItem: (itemId: string) =>
    apiRequest<{ ok: boolean }>(`/api/menu-items/${encodeURIComponent(itemId)}`, {
      method: 'DELETE',
    }),
  onboardRestaurant: (input: Omit<Restaurant, 'id' | 'approved' | 'rating' | 'reviewCount'>) =>
    apiRequest<{ restaurant: Restaurant }>('/api/restaurants', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  updateRestaurant: (
    restaurantId: string,
    patch: Partial<
      Pick<
        Restaurant,
        'tagline' | 'studentOfferBadge' | 'deliveryEstimate' | 'pickupEstimate' | 'operatingHours' | 'priceForTwo'
      >
    >
  ) =>
    apiRequest<{ restaurant: Restaurant }>(`/api/restaurants/${encodeURIComponent(restaurantId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  toggleRestaurantApproval: (restaurantId: string) =>
    apiRequest<{ restaurant: Restaurant }>(
      `/api/restaurants/${encodeURIComponent(restaurantId)}/approve`,
      { method: 'PATCH' }
    ),
  toggleStudentVerification: (studentId: string, status?: 'SIMULATED_VERIFIED' | 'PENDING') =>
    apiRequest<{ user: DemoUser }>(
      `/api/admin/students/${encodeURIComponent(studentId)}/verify`,
      { method: 'PATCH', body: JSON.stringify(status ? { status } : {}) }
    ),
  updateUserRole: (userId: string, role: DemoUser['role']) =>
    apiRequest<{ user: DemoUser }>(`/api/admin/users/${encodeURIComponent(userId)}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),
  createCampus: (input: Omit<Campus, 'id'>) =>
    apiRequest<{ campus: Campus }>('/api/campuses', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  addCampusLocation: (campusId: string, field: 'hostels' | 'pickupHubs', name: string) =>
    apiRequest<{ campus: Campus }>(`/api/campuses/${encodeURIComponent(campusId)}/locations`, {
      method: 'PATCH',
      body: JSON.stringify({ field, name }),
    }),
  createCampaign: (input: Omit<Campaign, 'id' | 'createdAt' | 'status'>) =>
    apiRequest<{ campaign: Campaign }>('/api/campaigns', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  toggleCampaign: (campaignId: string) =>
    apiRequest<{ campaign: Campaign }>(`/api/campaigns/${encodeURIComponent(campaignId)}/toggle`, {
      method: 'PATCH',
    }),
  createSupportTicket: (
    input: Omit<SupportTicket, 'id' | 'userId' | 'userName' | 'campusId' | 'status' | 'createdAt'>
  ) =>
    apiRequest<{ ticket: SupportTicket }>('/api/support-tickets', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  toggleSupportTicket: (ticketId: string) =>
    apiRequest<{ ticket: SupportTicket }>(
      `/api/support-tickets/${encodeURIComponent(ticketId)}/toggle`,
      { method: 'PATCH' }
    ),
  markAllNotificationsRead: () =>
    apiRequest<{ ok: boolean }>('/api/notifications/read-all', { method: 'POST' }),
  resetDemoEcosystem: () =>
    apiRequest<EcosystemState>('/api/ecosystem/reset', { method: 'POST' }),
};

export function subscribeToRealtimeStream(
  campusId: string,
  onEvent: () => void,
  onStatusChange?: (connected: boolean) => void
): () => void {
  if (typeof EventSource === 'undefined') {
    onStatusChange?.(false);
    return () => {};
  }
  const url = buildApiUrl(`/api/realtime/events?campusId=${encodeURIComponent(campusId)}`);
  const es = new EventSource(url, { withCredentials: true });
  const handler = () => onEvent();
  es.addEventListener('connected', () => onStatusChange?.(true));
  es.onopen = () => onStatusChange?.(true);
  es.onerror = () => onStatusChange?.(false);
  es.addEventListener('ecosystem:update', handler);
  es.addEventListener('crave:update', handler);
  es.addEventListener('order:update', handler);
  es.addEventListener('notification:new', handler);
  es.addEventListener('community:update', handler);
  return () => {
    onStatusChange?.(false);
    es.close();
  };
}

export async function uploadDishImage(file: File, _restaurantId?: string): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

  const res = await apiRequest<{ url: string }>('/api/uploads/dish-image', {
    method: 'POST',
    body: JSON.stringify({ dataUrl }),
  });
  if (res.ok && res.data?.url) {
    return res.data.url;
  }
  return dataUrl;
}
