import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { INITIAL_ECOSYSTEM_STATE } from '../data/seedData.ts';
import {
  apiClient,
  setStoredJwtToken,
  subscribeToRealtimeStream,
  type BackendHealth,
} from '../lib/api.ts';
import type {
  BudgetExpense,
  Campaign,
  Campus,
  CartItem,
  CommunityPost,
  Coupon,
  Craving,
  DemoUser,
  EcosystemState,
  FoodDrop,
  FoodReview,
  MenuAddon,
  MenuItem,
  Order,
  OrderStatus,
  Restaurant,
  SupportTicket,
  UserRole,
} from '../types/swiggy.ts';

const CART_STORAGE_KEY = 'swiggy_student_cart_v1';
const CAMPUS_STORAGE_KEY = 'swiggy_student_campus_v1';
const RECENT_VIEWED_KEY = 'swiggy_student_recent_v1';

export function getRoleDashboardPath(
  user: Pick<DemoUser, 'role' | 'onboardingComplete' | 'restaurantId'>
): string {
  if (user.role === 'PLATFORM_ADMIN') return '/admin';
  if (user.role === 'CAMPUS_ADMIN') return '/campus-admin';
  if (user.role === 'RESTAURANT_PARTNER') {
    return user.restaurantId ? '/restaurant/dashboard' : '/restaurant/onboarding';
  }
  return user.onboardingComplete === false ? '/onboarding' : '/home';
}

export function canRoleAccessPath(role: UserRole, path: string): boolean {
  const clean = path.split('?')[0].replace(/\/+$/, '') || '/';
  if (clean.startsWith('/admin')) return role === 'PLATFORM_ADMIN';
  if (clean.startsWith('/campus-admin')) return role === 'CAMPUS_ADMIN';
  if (clean.startsWith('/restaurant/onboarding')) {
    return role === 'STUDENT' || role === 'RESTAURANT_PARTNER';
  }
  if (clean.startsWith('/restaurant')) return role === 'RESTAURANT_PARTNER';
  if (
    clean.startsWith('/home') ||
    clean.startsWith('/discover') ||
    clean.startsWith('/restaurants') ||
    clean.startsWith('/food') ||
    clean.startsWith('/cart') ||
    clean.startsWith('/checkout') ||
    clean.startsWith('/orders') ||
    clean.startsWith('/ai-assistant') ||
    clean.startsWith('/student-pass') ||
    clean.startsWith('/budget') ||
    clean.startsWith('/onboarding')
  ) {
    return role === 'STUDENT';
  }
  if (clean.startsWith('/campus-crave') || clean.startsWith('/cravings') || clean.startsWith('/community')) {
    return role === 'STUDENT' || role === 'CAMPUS_ADMIN';
  }
  if (clean.startsWith('/campuses')) {
    return role === 'STUDENT' || role === 'CAMPUS_ADMIN' || role === 'PLATFORM_ADMIN';
  }
  return true;
}

interface ToastMessage {
  id: string;
  title: string;
  tone: 'success' | 'info' | 'error';
}

interface AppContextValue {
  currentPath: string;
  navigate: (path: string) => void;
  ecosystem: EcosystemState;
  demoAccounts: DemoUser[];
  isLoading: boolean;
  backendMode: 'MONGODB_LIVE' | 'LOCAL_DEMO';
  backendHealth: BackendHealth | null;
  realtimeConnected: boolean;
  refreshBackendHealth: () => Promise<BackendHealth | null>;
  isDemoModeEnabled: boolean;
  currentUser: DemoUser;
  authUser: DemoUser | null;
  authReady: boolean;
  isAuthenticated: boolean;
  pendingRedirectPath: string | null;
  setPendingRedirectPath: (path: string | null) => void;
  selectedCampusId: string;
  setSelectedCampusId: (campusId: string) => void;
  selectedCampus: Campus;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  cart: CartItem[];
  addToCart: (item: MenuItem, qty?: number, selectedAddons?: MenuAddon[]) => void;
  updateCartQty: (itemId: string, qty: number) => void;
  clearCart: () => void;
  cartSubtotal: number;
  cartCount: number;
  recentlyViewedIds: string[];
  recordRecentlyViewed: (itemId: string) => void;
  pendingCouponCode: string;
  setPendingCouponCode: (code: string) => void;
  toasts: ToastMessage[];
  pushToast: (title: string, tone?: 'success' | 'info' | 'error') => void;
  // Auth & Demo Switching
  demoModalOpen: boolean;
  setDemoModalOpen: (open: boolean) => void;
  openDemoModal: () => void;
  switchDemoUser: (
    userId: string,
    opts?: { redirectToDashboard?: boolean }
  ) => Promise<{ ok: boolean; user?: DemoUser; error?: string }>;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  signUpWithEmail: (input: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    campusId: string;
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
  }) => Promise<{ ok: boolean; error?: string }>;
  sendPhoneOtp: (phone: string) => Promise<{ ok: boolean; demoOtpHint?: string; error?: string }>;
  verifyPhoneOtp: (input: {
    phone: string;
    otp: string;
    name?: string;
    campusId?: string;
    role?: 'STUDENT' | 'RESTAURANT_PARTNER';
  }) => Promise<boolean>;
  sendPasswordReset: (email: string) => Promise<boolean>;
  updatePassword: (newPassword: string) => Promise<boolean>;
  resendVerificationEmail: (email: string) => Promise<boolean>;
  logout: () => Promise<boolean>;
  updateCurrentUserProfile: (patch: Partial<DemoUser>) => Promise<{ ok: boolean; error?: string }>;
  changeAccountPassword: (currentPassword: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  logoutAllDevices: () => Promise<{ ok: boolean; error?: string }>;
  requestAccountDeletion: (reason?: string) => Promise<{ ok: boolean; error?: string }>;
  // Orders & Coupons
  validateCoupon: (
    code: string,
    subtotal: number,
    restaurantId?: string,
    cartItems?: CartItem[]
  ) => { valid: boolean; discount: number; message: string; coupon?: Coupon };
  placeOrder: (opts: {
    fulfilmentType: 'DELIVERY' | 'PICKUP';
    deliveryAddress: string;
    couponCode?: string;
    paymentMethod?: 'UPI_DEMO' | 'STUDENT_WALLET' | 'PAY_AT_PICKUP';
    campusCraveCoordinated?: boolean;
    deliverySlotId?: string;
  }) => Promise<Order | null>;
  updateOrderStatus: (orderId: string, status: OrderStatus) => Promise<boolean>;
  cancelOrder: (orderId: string) => Promise<boolean>;
  redeemRewardPoints: (
    cost: number,
    rewardTitle: string,
    discountValue: number,
    minOrderAmount: number
  ) => Promise<boolean>;
  claimReferralBonus: () => Promise<boolean>;
  createCoupon: (coupon: Omit<Coupon, 'id' | 'usedCount'>) => Promise<boolean>;
  // Campus Crave
  findCompatibleCravings: (dishName: string, preferredTime?: string, maxBudget?: number) => Craving[];
  createCraving: (input: {
    dishName: string;
    category: string;
    maxBudget: number;
    preferredTime: string;
  }) => Promise<Craving | null>;
  joinCraving: (cravingId: string, quantity?: number) => Promise<boolean>;
  leaveCraving: (cravingId: string) => Promise<boolean>;
  createFoodDrop: (input: {
    cravingId?: string;
    restaurantId?: string;
    dishName: string;
    description: string;
    offerPrice: number;
    originalPrice: number;
    minOrders: number;
    maxQuantity?: number;
    fulfilmentType: 'SHARED_PICKUP' | 'HOSTEL_DROP';
    pickupPoint: string;
    expiresInHours: number;
  }) => Promise<FoodDrop | null>;
  confirmFoodDropOrder: (
    dropId: string,
    quantity?: number,
    paymentMethod?: 'UPI_DEMO' | 'STUDENT_WALLET',
    deliverySlotId?: string
  ) => Promise<boolean>;
  advanceFoodDropPrepStage: (
    dropId: string,
    stage: NonNullable<FoodDrop['prepStage']>
  ) => Promise<boolean>;
  simulateExpireDrop: (dropId: string) => Promise<boolean>;
  completeFoodDrop: (dropId: string) => Promise<boolean>;
  // Community
  createCommunityPost: (input: {
    postType: CommunityPost['postType'];
    title: string;
    body: string;
    hostelTag?: string;
    eventTime?: string;
    eventLocation?: string;
    targetRestaurantId?: string;
    targetRestaurantName?: string;
    photoUrl?: string;
  }) => Promise<boolean>;
  joinGroupPost: (postId: string) => Promise<boolean>;
  likeCommunityPost: (postId: string) => Promise<boolean>;
  commentCommunityPost: (postId: string, text: string) => Promise<boolean>;
  reportCommunityPost: (postId: string, reason: string) => Promise<boolean>;
  addGroupCartItem: (postId: string, menuItemId: string, quantity?: number) => Promise<boolean>;
  checkoutGroupOrder: (postId: string) => Promise<Order | null>;
  voteOnPoll: (pollId: string, optionId: string) => Promise<boolean>;
  createCommunityPoll: (question: string, options: string[]) => Promise<boolean>;
  deleteCommunityPost: (postId: string) => Promise<boolean>;
  // Verified Food Ratings & Reviews
  submitFoodReview: (input: {
    orderId: string;
    menuItemId: string;
    rating: number;
    restaurantRating?: number;
    comment: string;
    photoUrl?: string;
  }) => Promise<FoodReview | null>;
  editFoodReview: (
    reviewId: string,
    input: { rating: number; restaurantRating?: number; comment: string; photoUrl?: string }
  ) => Promise<FoodReview | null>;
  replyFoodReview: (reviewId: string, reply: string) => Promise<boolean>;
  reportFoodReview: (reviewId: string, reason: string) => Promise<boolean>;
  moderateFoodReview: (reviewId: string, status: 'VISIBLE' | 'HIDDEN') => Promise<boolean>;
  // Smart Budget manual expense log
  addManualExpense: (input: { title: string; amount: number; category: string }) => Promise<boolean>;
  deleteManualExpense: (expenseId: string) => Promise<boolean>;
  // Restaurant Partner & Admin
  toggleMenuItemAvailability: (itemId: string) => Promise<boolean>;
  updateMenuItemPrice: (itemId: string, price: number) => Promise<boolean>;
  updateMenuItem: (itemId: string, patch: Partial<MenuItem>) => Promise<boolean>;
  deleteMenuItem: (itemId: string) => Promise<boolean>;
  addMenuItem: (item: Omit<MenuItem, 'id' | 'restaurantName' | 'campusId'>) => Promise<boolean>;
  toggleRestaurantApproval: (restaurantId: string) => Promise<boolean>;
  updateRestaurantProfile: (restaurantId: string, patch: Partial<Restaurant>) => Promise<boolean>;
  registerRestaurantPartner: (input: {
    name: string;
    campusId: string;
    servedCampusIds?: string[];
    cuisines: string[];
    isPureVeg: boolean;
    pickupEstimate: string;
    priceForTwo: number;
    tagline: string;
    studentOfferBadge: string;
  }) => Promise<boolean>;
  verifyStudentAccount: (
    userId: string,
    status: 'SIMULATED_VERIFIED' | 'PENDING'
  ) => Promise<boolean>;
  updateUserRole: (userId: string, role: UserRole) => Promise<boolean>;
  createCampaign: (input: {
    title: string;
    description: string;
    campusId: string;
    couponCode?: string;
  }) => Promise<boolean>;
  toggleCampaignStatus: (campaignId: string) => Promise<boolean>;
  createSupportTicket: (input: {
    category: SupportTicket['category'];
    subject: string;
    message: string;
    orderId?: string;
  }) => Promise<boolean>;
  resolveSupportTicket: (ticketId: string) => Promise<boolean>;
  addCampus: (campus: Omit<Campus, 'id' | 'activeStudents'>) => Promise<boolean>;
  addCampusLocation: (
    campusId: string,
    kind: 'hostels' | 'pickupHubs',
    value: string
  ) => Promise<boolean>;
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  resetDemoData: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

const PUBLIC_PLACEHOLDER_STATE: EcosystemState = {
  ...INITIAL_ECOSYSTEM_STATE,
  users: [],
  orders: [],
  notifications: [],
  manualExpenses: [],
  supportTickets: [],
};

const GUEST_USER_STUB: DemoUser = {
  id: 'guest',
  name: 'Campus Guest',
  email: '',
  role: 'STUDENT',
  campusId: 'iit-madras',
  dietaryPreference: 'ALL',
  weeklyBudget: 700,
  monthlyBudget: 2800,
  studentPassActive: false,
  rewardPoints: 0,
  verificationStatus: 'PENDING',
  onboardingComplete: false,
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentPath, setCurrentPath] = useState<string>(() => window.location.pathname || '/');
  const [ecosystem, setEcosystem] = useState<EcosystemState>(PUBLIC_PLACEHOLDER_STATE);
  const [demoAccounts, setDemoAccounts] = useState<DemoUser[]>(() =>
    !import.meta.env.PROD ? INITIAL_ECOSYSTEM_STATE.users : []
  );
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [mongoConnected, setMongoConnected] = useState<boolean>(false);
  const [backendHealth, setBackendHealth] = useState<BackendHealth | null>(null);
  const [realtimeConnected, setRealtimeConnected] = useState<boolean>(false);
  const [serverHealthChecked, setServerHealthChecked] = useState<boolean>(false);
  const [serverDemoEnabled, setServerDemoEnabled] = useState<boolean>(!import.meta.env.PROD);
  const [authUser, setAuthUser] = useState<DemoUser | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [pendingRedirectPath, setPendingRedirectPath] = useState<string | null>(null);
  const [pendingResetToken, setPendingResetToken] = useState<string | null>(null);
  const [demoModalOpen, setDemoModalOpen] = useState<boolean>(false);
  const [selectedCampusId, setSelectedCampusIdState] = useState<string>(() => {
    return localStorage.getItem(CAMPUS_STORAGE_KEY) || 'iit-madras';
  });
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [pendingCouponCode, setPendingCouponCode] = useState<string>('');
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(RECENT_VIEWED_KEY);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });
  const recordRecentlyViewed = useCallback((itemId: string) => {
    setRecentlyViewedIds((prev) => {
      const next = [itemId, ...prev.filter((id) => id !== itemId)].slice(0, 6);
      try {
        localStorage.setItem(RECENT_VIEWED_KEY, JSON.stringify(next));
      } catch {
        // Ignore quota
      }
      return next;
    });
  }, []);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const inFlightKeysRef = useRef<Set<string>>(new Set());
  const attemptedExpireIdsRef = useRef<Set<string>>(new Set());

  const pushToast = useCallback((title: string, tone: 'success' | 'info' | 'error' = 'success') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, title, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const acquireActionLock = useCallback((key: string): boolean => {
    if (inFlightKeysRef.current.has(key)) return false;
    inFlightKeysRef.current.add(key);
    return true;
  }, []);

  const releaseActionLock = useCallback((key: string) => {
    inFlightKeysRef.current.delete(key);
  }, []);

  const navigate = useCallback((path: string) => {
    const targetPath = path.split('?')[0];
    if (path !== window.location.pathname + window.location.search) {
      window.history.pushState({}, '', path);
    }
    setCurrentPath(targetPath || '/');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPop = () => setCurrentPath(window.location.pathname || '/');
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const refreshFromBackend = useCallback(async () => {
    const sessRes = await apiClient.getSession();
    if (sessRes.ok && sessRes.data) {
      if (sessRes.data.authenticated && sessRes.data.user) {
        setAuthUser(sessRes.data.user);
      } else {
        setAuthUser(null);
      }
      setEcosystem({
        ...PUBLIC_PLACEHOLDER_STATE,
        ...sessRes.data.ecosystem,
        manualExpenses: sessRes.data.ecosystem.manualExpenses || [],
      });
      return;
    }

    const catRes = await apiClient.getCatalog();
    if (catRes.ok && catRes.data) {
      setEcosystem({
        ...PUBLIC_PLACEHOLDER_STATE,
        ...catRes.data,
      });
    }
  }, []);

  // Initial hydration from Express + MongoDB / Local API
  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      const healthRes = await apiClient.getHealth();
      const envClientDemoFlag =
        import.meta.env.VITE_ENABLE_DEMO_LOGIN === 'true' ||
        import.meta.env.VITE_ENABLE_DEMO_SWITCHER === 'true';
      const demoAllowed =
        healthRes.ok && healthRes.data
          ? Boolean(healthRes.data.demoLoginEnabled ?? healthRes.data.demoModeEnabled)
          : !import.meta.env.PROD || envClientDemoFlag;
      if (active && healthRes.ok && healthRes.data) {
        setBackendHealth(healthRes.data);
        setMongoConnected(Boolean(healthRes.data.mongoConnected));
        setServerDemoEnabled(demoAllowed);
        setServerHealthChecked(true);
      } else if (active) {
        setBackendHealth(null);
        setServerDemoEnabled(demoAllowed);
      }

      if (demoAllowed) {
        const demoRes = await apiClient.getDemoUsers();
        if (active && demoRes.ok && demoRes.data?.users) {
          setDemoAccounts(demoRes.data.users);
        }
      } else if (active) {
        setDemoAccounts([]);
      }

      // Check existing JWT session cleanly (returns HTTP 200 whether logged in or public visitor)
      const sessRes = await apiClient.getSession();
      if (active && sessRes.ok && sessRes.data) {
        if (sessRes.data.authenticated && sessRes.data.user) {
          setAuthUser(sessRes.data.user);
        } else {
          setStoredJwtToken(null);
          setAuthUser(null);
        }
        setEcosystem({
          ...PUBLIC_PLACEHOLDER_STATE,
          ...sessRes.data.ecosystem,
          manualExpenses: sessRes.data.ecosystem.manualExpenses || [],
        });
      }
      if (active) {
        setAuthReady(true);
        setIsLoading(false);
      }
    };
    void bootstrap();
    return () => {
      active = false;
    };
  }, []);

  // Live SSE realtime subscription ONLY while authenticated (auto-disconnects on logout)
  useEffect(() => {
    if (!authUser?.id) {
      setRealtimeConnected(false);
      return;
    }
    return subscribeToRealtimeStream(
      selectedCampusId,
      () => {
        void refreshFromBackend();
      },
      setRealtimeConnected
    );
  }, [authUser?.id, refreshFromBackend, selectedCampusId]);

  const refreshBackendHealth = useCallback(async (): Promise<BackendHealth | null> => {
    const res = await apiClient.getHealth();
    if (res.ok && res.data) {
      setBackendHealth(res.data);
      setMongoConnected(Boolean(res.data.mongoConnected));
      return res.data;
    }
    setBackendHealth(null);
    return null;
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore quota issues
    }
  }, [cart]);

  const currentUser = authUser || GUEST_USER_STUB;

  const selectedCampus = useMemo(() => {
    return (
      ecosystem.campuses.find((c) => c.id === selectedCampusId) ||
      ecosystem.campuses[0] ||
      INITIAL_ECOSYSTEM_STATE.campuses[0]
    );
  }, [ecosystem.campuses, selectedCampusId]);

  const setSelectedCampusId = useCallback(
    (campusId: string) => {
      setSelectedCampusIdState(campusId);
      localStorage.setItem(CAMPUS_STORAGE_KEY, campusId);
      const campus = ecosystem.campuses.find((c) => c.id === campusId);
      if (campus) {
        pushToast(`Switched campus to ${campus.collegeName}`, 'info');
      }
    },
    [ecosystem.campuses, pushToast]
  );

  const isDemoModeEnabled = serverHealthChecked
    ? serverDemoEnabled
    : !import.meta.env.PROD ||
      import.meta.env.VITE_ENABLE_DEMO_LOGIN === 'true' ||
      import.meta.env.VITE_ENABLE_DEMO_SWITCHER === 'true';

  const navigateAfterAuth = useCallback(
    (user: DemoUser) => {
      const targetRedirect = pendingRedirectPath;
      setPendingRedirectPath(null);
      if (targetRedirect && canRoleAccessPath(user.role, targetRedirect)) {
        navigate(targetRedirect);
        return;
      }
      navigate(getRoleDashboardPath(user));
    },
    [navigate, pendingRedirectPath]
  );

  const hydrateFromAuthSuccess = useCallback(
    async (user: DemoUser, token?: string): Promise<DemoUser> => {
      if (token) setStoredJwtToken(token);
      setAuthUser(user);
      if (user.campusId) {
        setSelectedCampusIdState(user.campusId);
        localStorage.setItem(CAMPUS_STORAGE_KEY, user.campusId);
      }
      const wsRes = await apiClient.getWorkspace();
      if (wsRes.ok && wsRes.data) {
        setAuthUser(wsRes.data.user);
        setEcosystem({
          ...PUBLIC_PLACEHOLDER_STATE,
          ...wsRes.data.ecosystem,
          manualExpenses: wsRes.data.ecosystem.manualExpenses || [],
        });
        return wsRes.data.user;
      }
      return user;
    },
    []
  );

  const switchDemoUser = useCallback(
    async (
      userId: string,
      opts?: { redirectToDashboard?: boolean }
    ): Promise<{ ok: boolean; user?: DemoUser; error?: string }> => {
      if (!isDemoModeEnabled) {
        const msg = 'Demo login is disabled in production mode.';
        pushToast(msg, 'error');
        return { ok: false, error: msg };
      }
      const target = demoAccounts.find((u) => u.id === userId);
      if (target && (target.demoPassword || mongoConnected)) {
        const loginRes = await apiClient.login({
          email: target.email,
          password: target.demoPassword || 'demo123',
        });
        if (!loginRes.ok || !loginRes.data) {
          const msg = loginRes.error || 'Demo sign-in failed.';
          pushToast(msg, 'error');
          return { ok: false, error: msg };
        }
        const hydrated = await hydrateFromAuthSuccess(loginRes.data.user, loginRes.data.token);
        pushToast(`Signed in as ${hydrated.name} (${hydrated.role.replace(/_/g, ' ')})`, 'info');
        if (opts?.redirectToDashboard) {
          navigateAfterAuth(hydrated);
        }
        return { ok: true, user: hydrated };
      }
      if (mongoConnected) {
        const msg = 'Demo credentials unavailable for MongoDB login.';
        pushToast(msg, 'error');
        return { ok: false, error: msg };
      }
      const res = await apiClient.demoLogin(userId);
      if (!res.ok || !res.data) {
        const msg = res.error || 'Unable to switch demo account.';
        pushToast(msg, 'error');
        return { ok: false, error: msg };
      }
      const hydrated = await hydrateFromAuthSuccess(res.data.user, res.data.token);
      pushToast(`Signed in as ${hydrated.name} (${hydrated.role.replace(/_/g, ' ')})`, 'info');
      if (opts?.redirectToDashboard) {
        navigateAfterAuth(hydrated);
      }
      return { ok: true, user: hydrated };
    },
    [demoAccounts, hydrateFromAuthSuccess, isDemoModeEnabled, mongoConnected, navigateAfterAuth, pushToast]
  );

  const signInWithGoogle = useCallback(async () => {
    if (!isDemoModeEnabled) {
      pushToast('Google OAuth requires configured OAuth client credentials. Use Email or Phone OTP.', 'info');
      return;
    }
    await switchDemoUser('stu-a', { redirectToDashboard: true });
  }, [isDemoModeEnabled, pushToast, switchDemoUser]);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      const res = await apiClient.login({ email, password });
      if (!res.ok || !res.data) {
        const msg = res.error || 'Sign-in failed.';
        pushToast(msg, 'error');
        return { ok: false, error: msg };
      }
      const hydrated = await hydrateFromAuthSuccess(res.data.user, res.data.token);
      pushToast(`Welcome back, ${hydrated.name}!`, 'success');
      navigateAfterAuth(hydrated);
      return { ok: true };
    },
    [hydrateFromAuthSuccess, navigateAfterAuth, pushToast]
  );

  const signUpWithEmail = useCallback(
    async (input: {
      name: string;
      email: string;
      password: string;
      role: UserRole;
      campusId: string;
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
    }): Promise<{ ok: boolean; error?: string }> => {
      const safeRole: UserRole =
        input.role === 'RESTAURANT_PARTNER' ? 'RESTAURANT_PARTNER' : 'STUDENT';
      const res = await apiClient.register({
        name: input.name,
        email: input.email,
        password: input.password,
        campusId: input.campusId,
        role: safeRole,
        collegeIdNumber: input.collegeIdNumber,
        restaurantDetails: input.restaurantDetails,
      });
      if (!res.ok || !res.data) {
        const msg = res.error || 'Registration failed.';
        pushToast(msg, 'error');
        return { ok: false, error: msg };
      }
      const hydrated = await hydrateFromAuthSuccess(res.data.user, res.data.token);
      pushToast(`Created ${safeRole.replace(/_/g, ' ')} account for ${hydrated.name}!`, 'success');
      navigate(
        safeRole === 'RESTAURANT_PARTNER'
          ? hydrated.restaurantId
            ? '/restaurant/dashboard'
            : '/restaurant/onboarding'
          : '/onboarding'
      );
      return { ok: true };
    },
    [hydrateFromAuthSuccess, navigate, pushToast]
  );

  const sendPhoneOtp = useCallback(
    async (phone: string): Promise<{ ok: boolean; demoOtpHint?: string; error?: string }> => {
      const res = await apiClient.sendOtp(phone);
      if (!res.ok || !res.data) {
        const msg = res.error || 'Could not send OTP.';
        pushToast(msg, 'error');
        return { ok: false, error: msg };
      }
      if (res.data.demoOtp) {
        pushToast(`Demo OTP ${res.data.demoOtp} sent (Local Demo Mode).`, 'info');
      } else {
        pushToast('Verification OTP sent to your phone.', 'success');
      }
      return { ok: true, demoOtpHint: res.data.demoOtp };
    },
    [pushToast]
  );

  const verifyPhoneOtp = useCallback(
    async (input: {
      phone: string;
      otp: string;
      name?: string;
      campusId?: string;
      role?: 'STUDENT' | 'RESTAURANT_PARTNER';
    }): Promise<boolean> => {
      const res = await apiClient.verifyOtp(
        input.phone,
        input.otp,
        input.campusId || selectedCampusId
      );
      if (!res.ok || !res.data) {
        pushToast(res.error || 'OTP verification failed.', 'error');
        return false;
      }
      const hydrated = await hydrateFromAuthSuccess(res.data.user, res.data.token);
      pushToast('Mobile number verified!', 'success');
      navigateAfterAuth(hydrated);
      return true;
    },
    [hydrateFromAuthSuccess, navigateAfterAuth, pushToast, selectedCampusId]
  );

  const sendPasswordReset = useCallback(
    async (email: string): Promise<boolean> => {
      const res = await apiClient.forgotPassword(email);
      if (!res.ok || !res.data) {
        pushToast(res.error || 'Could not initiate password recovery.', 'error');
        return false;
      }
      if (res.data.resetToken) {
        setPendingResetToken(res.data.resetToken);
      }
      pushToast(res.data.message || `Password recovery link generated for ${email}.`, 'success');
      return true;
    },
    [pushToast]
  );

  const updatePassword = useCallback(
    async (newPassword: string): Promise<boolean> => {
      const resetToken = pendingResetToken || undefined;
      const res = await apiClient.resetPassword({ resetToken, newPassword });
      if (!res.ok) {
        pushToast(res.error || 'Could not update password.', 'error');
        return false;
      }
      setPendingResetToken(null);
      pushToast('Password updated! Please sign in with your new password.', 'success');
      navigate('/login');
      return true;
    },
    [navigate, pendingResetToken, pushToast]
  );

  const resendVerificationEmail = useCallback(
    async (email: string): Promise<boolean> => {
      if (!email.trim()) {
        pushToast('Enter your account email first.', 'error');
        return false;
      }
      const res = await apiClient.verifyEmailRequest();
      if (!res.ok || !res.data) {
        pushToast(res.error || 'Unable to trigger verification email.', 'error');
        return false;
      }
      if (res.data.verificationToken) {
        const verified = await apiClient.verifyEmail(res.data.verificationToken);
        if (verified.ok && verified.data?.user) {
          setAuthUser(verified.data.user);
          pushToast('Email verified cleanly in Demo Mode!', 'success');
          return true;
        }
      }
      pushToast(res.data.message || `Verification queued for ${email.trim()}.`, 'info');
      return true;
    },
    [pushToast]
  );

  const logout = useCallback(async (): Promise<boolean> => {
    if (!acquireActionLock('auth:logout')) return false;
    try {
      const res = await apiClient.logout();
      if (!res.ok) {
        pushToast(
          res.error ||
            'Logout failed due to a network or server error. Your server session may still be active.',
          'error'
        );
        return false;
      }
      setStoredJwtToken(null);
      setAuthUser(null);
      setPendingRedirectPath(null);
      setPendingCouponCode('');
      setPendingResetToken(null);
      setCart([]);
      setRecentlyViewedIds([]);
      try {
        localStorage.removeItem(CART_STORAGE_KEY);
        localStorage.removeItem(RECENT_VIEWED_KEY);
      } catch {
        // Ignore storage cleanup errors
      }
      setEcosystem({ ...PUBLIC_PLACEHOLDER_STATE });
      if (window.location.pathname !== '/') {
        window.history.replaceState({}, '', '/');
      }
      setCurrentPath('/');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      await refreshFromBackend();
      pushToast('Signed out cleanly.', 'info');
      return true;
    } finally {
      releaseActionLock('auth:logout');
    }
  }, [acquireActionLock, pushToast, refreshFromBackend, releaseActionLock]);

  const updateCurrentUserProfile = useCallback(
    async (patch: Partial<DemoUser>): Promise<{ ok: boolean; error?: string }> => {
      const res = await apiClient.updateProfile(patch);
      if (!res.ok || !res.data) {
        const msg = res.error || 'Failed to save profile preferences.';
        pushToast(msg, 'error');
        return { ok: false, error: msg };
      }
      const saved = res.data.user;
      setAuthUser(saved);
      setEcosystem((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.id === saved.id ? saved : u)),
      }));
      if (patch.campusId) {
        setSelectedCampusIdState(patch.campusId);
        localStorage.setItem(CAMPUS_STORAGE_KEY, patch.campusId);
      }
      pushToast('Profile & preferences saved', 'success');
      return { ok: true };
    },
    [pushToast]
  );

  const changeAccountPassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<{ ok: boolean; error?: string }> => {
      const res = await apiClient.changePassword(currentPassword, newPassword);
      if (!res.ok || !res.data) {
        const msg = res.error || 'Failed to change password.';
        pushToast(msg, 'error');
        return { ok: false, error: msg };
      }
      if (res.data.token) setStoredJwtToken(res.data.token);
      if (res.data.user) setAuthUser(res.data.user);
      pushToast('Password updated and previous device sessions revoked.', 'success');
      return { ok: true };
    },
    [pushToast]
  );

  const logoutAllDevices = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    const res = await apiClient.revokeAllSessions();
    if (!res.ok) {
      const msg = res.error || 'Could not revoke sessions on server.';
      pushToast(msg, 'error');
      return { ok: false, error: msg };
    }
    setStoredJwtToken(null);
    setAuthUser(null);
    setPendingRedirectPath(null);
    setRealtimeConnected(false);
    setEcosystem(PUBLIC_PLACEHOLDER_STATE);
    await refreshFromBackend();
    navigate('/');
    pushToast('Signed out from all active devices.', 'info');
    return { ok: true };
  }, [navigate, pushToast, refreshFromBackend]);

  const requestAccountDeletion = useCallback(
    async (reason?: string): Promise<{ ok: boolean; error?: string }> => {
      const res = await apiClient.requestAccountDeletion('DELETE', reason);
      if (!res.ok || !res.data) {
        const msg = res.error || 'Failed to submit deletion request.';
        pushToast(msg, 'error');
        return { ok: false, error: msg };
      }
      setAuthUser(res.data.user);
      await refreshFromBackend();
      pushToast('Account deletion request submitted for review.', 'info');
      return { ok: true };
    },
    [pushToast, refreshFromBackend]
  );

  // ---------- CART ----------

  const addToCart = useCallback(
    (item: MenuItem, qty = 1, selectedAddons?: MenuAddon[]) => {
      const addons = selectedAddons && selectedAddons.length > 0 ? selectedAddons : undefined;
      const addonCost = (addons || []).reduce((s, a) => s + a.price, 0);
      setCart((prev) => {
        const existing = prev.find((c) => c.menuItem.id === item.id);
        if (existing) {
          return prev.map((c) =>
            c.menuItem.id === item.id
              ? { ...c, quantity: c.quantity + qty, selectedAddons: addons ?? c.selectedAddons }
              : c
          );
        }
        return [...prev, { menuItem: item, quantity: qty, selectedAddons: addons }];
      });
      pushToast(`Added ${item.name} (₹${item.price + addonCost}) to cart`, 'success');
    },
    [pushToast]
  );

  const updateCartQty = useCallback((itemId: string, qty: number) => {
    setCart((prev) => {
      if (qty <= 0) return prev.filter((c) => c.menuItem.id !== itemId);
      return prev.map((c) => (c.menuItem.id === itemId ? { ...c, quantity: qty } : c));
    });
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const cartSubtotal = useMemo(
    () =>
      cart.reduce((sum, c) => {
        const addonSum = (c.selectedAddons || []).reduce((s, a) => s + a.price, 0);
        return sum + (c.menuItem.price + addonSum) * c.quantity;
      }, 0),
    [cart]
  );

  const cartCount = useMemo(
    () => cart.reduce((sum, c) => sum + c.quantity, 0),
    [cart]
  );

  const validateCoupon = useCallback(
    (code: string, subtotal: number, restaurantId?: string, cartItems?: CartItem[]) => {
      const normalized = code.trim().toUpperCase();
      const coupon = ecosystem.coupons.find((c) => c.code === normalized);
      if (!coupon) {
        return { valid: false, discount: 0, message: 'Coupon code not recognized.' };
      }
      const expStr = coupon.expiresAt.includes('T')
        ? coupon.expiresAt
        : `${coupon.expiresAt}T23:59:59`;
      const expTs = new Date(expStr).getTime();
      if (!Number.isNaN(expTs) && expTs < Date.now()) {
        return { valid: false, discount: 0, message: `Coupon ${coupon.code} expired.` };
      }
      if (coupon.studentPassOnly && !currentUser.studentPassActive) {
        return {
          valid: false,
          discount: 0,
          message: 'Requires an active Student Pass membership.',
        };
      }
      if (coupon.usedCount >= coupon.redemptionLimit) {
        return { valid: false, discount: 0, message: 'Redemption limit reached for this coupon.' };
      }

      let eligibleSubtotal = subtotal;
      if (cartItems && cartItems.length > 0) {
        const eligibleItems =
          coupon.eligibleRestaurantIds.length > 0
            ? cartItems.filter((c) => coupon.eligibleRestaurantIds.includes(c.menuItem.restaurantId))
            : cartItems;
        eligibleSubtotal = eligibleItems.reduce((sum, c) => sum + c.menuItem.price * c.quantity, 0);
        if (eligibleItems.length === 0 || eligibleSubtotal <= 0) {
          return {
            valid: false,
            discount: 0,
            message: 'Not eligible for the selected restaurant(s) in your cart.',
          };
        }
      } else if (
        restaurantId &&
        coupon.eligibleRestaurantIds.length > 0 &&
        !coupon.eligibleRestaurantIds.includes(restaurantId)
      ) {
        return {
          valid: false,
          discount: 0,
          message: 'Not eligible for the selected restaurant.',
        };
      }

      if (eligibleSubtotal < coupon.minOrderAmount) {
        return {
          valid: false,
          discount: 0,
          message: `Minimum eligible order ₹${coupon.minOrderAmount} required (add ₹${coupon.minOrderAmount - eligibleSubtotal} more).`,
        };
      }
      const rawDiscount =
        coupon.discountType === 'FLAT'
          ? coupon.discountValue
          : Math.round((eligibleSubtotal * coupon.discountValue) / 100);
      const discount = Math.min(rawDiscount, coupon.maxDiscount, eligibleSubtotal);
      return {
        valid: true,
        discount,
        coupon,
        message: `${coupon.code} applied! You save ₹${discount}.`,
      };
    },
    [currentUser.studentPassActive, ecosystem.coupons]
  );

  // ---------- ORDERS & REWARDS ----------

  const placeOrder = useCallback(
    async ({
      fulfilmentType,
      deliveryAddress,
      couponCode,
      paymentMethod = 'UPI_DEMO',
      campusCraveCoordinated,
      deliverySlotId,
    }: {
      fulfilmentType: 'DELIVERY' | 'PICKUP';
      deliveryAddress: string;
      couponCode?: string;
      paymentMethod?: 'UPI_DEMO' | 'STUDENT_WALLET' | 'PAY_AT_PICKUP';
      campusCraveCoordinated?: boolean;
      deliverySlotId?: string;
    }): Promise<Order | null> => {
      if (!acquireActionLock('place-order')) {
        pushToast('Order submission already in progress...', 'info');
        return null;
      }
      try {
        const res = await apiClient.placeOrder({
          items: cart.map((c) => ({
            menuItemId: c.menuItem.id,
            quantity: c.quantity,
            selectedAddonIds: c.selectedAddons?.map((a) => a.id),
          })),
          fulfilmentType,
          deliveryAddress,
          couponCode,
          paymentMethod,
          campusId: selectedCampusId,
          campusCraveCoordinated,
          deliverySlotId,
        });
        if (!res.ok || !res.data || res.data.orders.length === 0) {
          pushToast(res.error || 'Could not place order.', 'error');
          return null;
        }
        clearCart();
        setPendingCouponCode('');
        await refreshFromBackend();
        pushToast(`Order #${res.data.orders[0].id} placed! Earned Student Pass points.`, 'success');
        return res.data.orders[0];
      } finally {
        releaseActionLock('place-order');
      }
    },
    [
      acquireActionLock,
      cart,
      clearCart,
      pushToast,
      refreshFromBackend,
      releaseActionLock,
      selectedCampusId,
    ]
  );

  const updateOrderStatus = useCallback(
    async (orderId: string, status: OrderStatus): Promise<boolean> => {
      const res = await apiClient.updateOrderStatus(orderId, status);
      if (!res.ok) {
        pushToast(res.error || 'Failed to update order status.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast(`Order #${orderId} updated to ${status.replace('_', ' ')}`, 'info');
      return true;
    },
    [pushToast, refreshFromBackend]
  );

  const cancelOrder = useCallback(
    async (orderId: string): Promise<boolean> => {
      if (!acquireActionLock(`cancel-order:${orderId}`)) return false;
      try {
        const res = await apiClient.cancelOrder(orderId);
        if (!res.ok) {
          pushToast(res.error || 'Failed to cancel order.', 'error');
          return false;
        }
        const cancelledOrder = res.data?.order;
        if (cancelledOrder) {
          setEcosystem((prev) => ({
            ...prev,
            orders: prev.orders.map((o) => (o.id === orderId ? cancelledOrder : o)),
          }));
        }
        await refreshFromBackend();
        pushToast(`Order #${orderId} cancelled. Simulated refund reflected in Smart Budget.`, 'info');
        return true;
      } finally {
        releaseActionLock(`cancel-order:${orderId}`);
      }
    },
    [acquireActionLock, pushToast, refreshFromBackend, releaseActionLock]
  );

  const redeemRewardPoints = useCallback(
    async (
      cost: number,
      rewardTitle: string,
      discountValue: number,
      minOrderAmount: number
    ): Promise<boolean> => {
      if (!acquireActionLock('redeem-points')) return false;
      try {
        const res = await apiClient.redeemPoints(cost, rewardTitle, discountValue, minOrderAmount);
        if (!res.ok || !res.data) {
          pushToast(res.error || 'Reward redemption failed.', 'error');
          return false;
        }
        setPendingCouponCode(res.data.coupon.code);
        await refreshFromBackend();
        pushToast(`Unlocked ${res.data.coupon.code}! Saved to your Coupon Wallet.`, 'success');
        return true;
      } finally {
        releaseActionLock('redeem-points');
      }
    },
    [acquireActionLock, pushToast, refreshFromBackend, releaseActionLock]
  );

  const claimReferralBonus = useCallback(async (): Promise<boolean> => {
    if (!acquireActionLock('refer-friend')) return false;
    try {
      const res = await apiClient.referFriend();
      if (!res.ok) {
        pushToast(res.error || 'Failed to credit referral bonus.', 'error');
        return false;
      }
      await refreshFromBackend();
      return true;
    } finally {
      releaseActionLock('refer-friend');
    }
  }, [acquireActionLock, pushToast, refreshFromBackend, releaseActionLock]);

  const createCoupon = useCallback(
    async (coupon: Omit<Coupon, 'id' | 'usedCount'>): Promise<boolean> => {
      const res = await apiClient.createCoupon(coupon);
      if (!res.ok || !res.data) {
        pushToast(res.error || 'Failed to publish coupon.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast(`Published offer coupon ${res.data.coupon.code} to campus!`, 'success');
      return true;
    },
    [pushToast, refreshFromBackend]
  );

  // ---------- CAMPUS CRAVE FLAGSHIP ----------

  const findCompatibleCravings = useCallback(
    (dishName: string, preferredTime?: string, maxBudget?: number) => {
      const tokens = dishName
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length >= 3);
      if (tokens.length === 0) return [];
      return ecosystem.cravings.filter((c) => {
        if (c.campusId !== selectedCampusId) return false;
        if (c.status === 'EXPIRED' || c.status === 'FULFILLED') return false;
        const lowerDish = c.dishName.toLowerCase();
        const dishMatch = tokens.some((tok) => lowerDish.includes(tok));
        if (!dishMatch) return false;
        const budgetClose = maxBudget ? Math.abs(c.maxBudget - maxBudget) <= 80 : true;
        const timeToken = preferredTime?.toLowerCase().split(/[\s,]+/)[0];
        const timeClose = timeToken ? c.preferredTime.toLowerCase().includes(timeToken) : true;
        return budgetClose && timeClose;
      });
    },
    [ecosystem.cravings, selectedCampusId]
  );

  const createCraving = useCallback(
    async (input: {
      dishName: string;
      category: string;
      maxBudget: number;
      preferredTime: string;
    }): Promise<Craving | null> => {
      const lockKey = `create-craving:${input.dishName.trim().toLowerCase()}`;
      if (!acquireActionLock(lockKey)) return null;
      try {
        const res = await apiClient.createCraving({ ...input, campusId: selectedCampusId });
        if (!res.ok || !res.data) {
          pushToast(res.error || 'Failed to publish Campus Crave.', 'error');
          return null;
        }
        await refreshFromBackend();
        pushToast(`Posted Campus Crave: "${res.data.craving.dishName}"`, 'success');
        return res.data.craving;
      } finally {
        releaseActionLock(lockKey);
      }
    },
    [acquireActionLock, pushToast, refreshFromBackend, releaseActionLock, selectedCampusId]
  );

  const joinCraving = useCallback(
    async (cravingId: string, quantity = 1): Promise<boolean> => {
      const lockKey = `join-craving:${cravingId}`;
      if (!acquireActionLock(lockKey)) return false;
      try {
        const res = await apiClient.joinCraving(cravingId, quantity);
        if (!res.ok) {
          pushToast(res.error || 'Could not join craving pool.', 'error');
          return false;
        }
        await refreshFromBackend();
        pushToast(`Joined craving (+${quantity})! Demand counter updated for your campus.`, 'success');
        return true;
      } finally {
        releaseActionLock(lockKey);
      }
    },
    [acquireActionLock, pushToast, refreshFromBackend, releaseActionLock]
  );

  const leaveCraving = useCallback(
    async (cravingId: string): Promise<boolean> => {
      const lockKey = `leave-craving:${cravingId}`;
      if (!acquireActionLock(lockKey)) return false;
      try {
        const res = await apiClient.leaveCraving(cravingId);
        if (!res.ok) {
          pushToast(res.error || 'Could not leave craving pool.', 'error');
          return false;
        }
        await refreshFromBackend();
        pushToast('Left craving pool cleanly.', 'info');
        return true;
      } finally {
        releaseActionLock(lockKey);
      }
    },
    [acquireActionLock, pushToast, refreshFromBackend, releaseActionLock]
  );

  const createFoodDrop = useCallback(
    async (input: {
      cravingId?: string;
      restaurantId?: string;
      dishName: string;
      description: string;
      offerPrice: number;
      originalPrice: number;
      minOrders: number;
      maxQuantity?: number;
      fulfilmentType: 'SHARED_PICKUP' | 'HOSTEL_DROP';
      pickupPoint: string;
      expiresInHours: number;
    }): Promise<FoodDrop | null> => {
      if (!acquireActionLock('create-drop')) return null;
      try {
        const res = await apiClient.createFoodDrop({
          ...input,
          campusId: selectedCampusId,
          restaurantId:
            input.restaurantId || currentUser.restaurantId || ecosystem.restaurants[0]?.id,
          durationMinutes: Math.max(15, Math.round((input.expiresInHours || 2) * 60)),
        });
        if (!res.ok || !res.data) {
          pushToast(res.error || 'Failed to publish Food Drop.', 'error');
          return null;
        }
        await refreshFromBackend();
        pushToast(`Food Drop "${res.data.drop.dishName}" published to campus!`, 'success');
        return res.data.drop;
      } finally {
        releaseActionLock('create-drop');
      }
    },
    [
      acquireActionLock,
      currentUser.restaurantId,
      ecosystem.restaurants,
      pushToast,
      refreshFromBackend,
      releaseActionLock,
      selectedCampusId,
    ]
  );

  const confirmFoodDropOrder = useCallback(
    async (
      dropId: string,
      quantity = 1,
      _paymentMethod: 'UPI_DEMO' | 'STUDENT_WALLET' = 'UPI_DEMO',
      deliverySlotId?: string
    ): Promise<boolean> => {
      const lockKey = `confirm-drop:${dropId}`;
      if (!acquireActionLock(lockKey)) return false;
      try {
        const res = await apiClient.confirmFoodDrop(dropId, quantity, deliverySlotId);
        if (!res.ok || !res.data) {
          pushToast(res.error || 'Could not confirm Food Drop order.', 'error');
          return false;
        }
        await refreshFromBackend();
        const { drop, justActivated, order } = res.data;
        const batchSuffix = order?.batchId
          ? ` · Batch #${order.batchNumber} (${order.batchOrderCount}/10)`
          : '';
        if (justActivated) {
          pushToast(
            `Threshold reached (${drop.confirmedCount}/${drop.minOrders})! Deal ACTIVATED${batchSuffix}!`,
            'success'
          );
        } else if (drop.status === 'ACTIVATED') {
          pushToast(
            `Confirmed ${quantity}x on activated Food Drop!${batchSuffix}`,
            'success'
          );
        } else {
          pushToast(
            `Confirmed ${quantity}x! (${drop.confirmedCount}/${drop.minOrders})${batchSuffix}. Simulated hold placed.`,
            'success'
          );
        }
        return true;
      } finally {
        releaseActionLock(lockKey);
      }
    },
    [acquireActionLock, pushToast, refreshFromBackend, releaseActionLock]
  );

  const simulateExpireDrop = useCallback(
    async (dropId: string): Promise<boolean> => {
      const lockKey = `expire-drop:${dropId}`;
      if (!acquireActionLock(lockKey)) return false;
      try {
        const res = await apiClient.expireFoodDrop(dropId);
        if (!res.ok) {
          pushToast(res.error || 'Could not expire Food Drop.', 'error');
          return false;
        }
        await refreshFromBackend();
        pushToast(
          'Drop expired below minimum threshold — simulated refunds issued & budget restored.',
          'info'
        );
        return true;
      } finally {
        releaseActionLock(lockKey);
      }
    },
    [acquireActionLock, pushToast, refreshFromBackend, releaseActionLock]
  );

  const advanceFoodDropPrepStage = useCallback(
    async (dropId: string, stage: NonNullable<FoodDrop['prepStage']>): Promise<boolean> => {
      const res = await apiClient.advanceDropStage(dropId, stage);
      if (!res.ok) {
        pushToast(res.error || 'Failed to update Food Drop preparation stage.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast(`Food Drop stage updated to ${stage.replace(/_/g, ' ')}`, 'success');
      return true;
    },
    [pushToast, refreshFromBackend]
  );

  const completeFoodDrop = useCallback(
    async (dropId: string): Promise<boolean> => {
      const res = await apiClient.advanceDropStage(dropId, 'COMPLETED');
      if (!res.ok) {
        pushToast(res.error || 'Failed to complete Food Drop.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast('Food Drop marked COMPLETED & batch orders delivered!', 'success');
      return true;
    },
    [pushToast, refreshFromBackend]
  );

  // Automatic deadline sweep: expire OPEN Food Drops past deadline when signed in
  useEffect(() => {
    if (!authUser) return;
    const checkExpiredDrops = () => {
      const nowMs = Date.now();
      const expiredOpen = ecosystem.foodDrops.filter(
        (d) =>
          d.status === 'OPEN' &&
          d.confirmedCount < d.minOrders &&
          new Date(d.expiresAt).getTime() <= nowMs &&
          !attemptedExpireIdsRef.current.has(d.id)
      );
      for (const d of expiredOpen) {
        attemptedExpireIdsRef.current.add(d.id);
        void simulateExpireDrop(d.id);
      }
    };
    checkExpiredDrops();
    const timer = window.setInterval(checkExpiredDrops, 15_000);
    return () => window.clearInterval(timer);
  }, [authUser, ecosystem.foodDrops, simulateExpireDrop]);

  // ---------- COMMUNITY & BUDGET ----------

  const createCommunityPost = useCallback(
    async (input: {
      postType: CommunityPost['postType'];
      title: string;
      body: string;
      hostelTag?: string;
      eventTime?: string;
      eventLocation?: string;
      targetRestaurantId?: string;
      targetRestaurantName?: string;
      photoUrl?: string;
    }): Promise<boolean> => {
      const res = await apiClient.createCommunityPost({
        ...input,
        campusId: selectedCampusId,
        hostelTag: input.hostelTag || currentUser.hostelBlock || 'Campus-Wide',
      });
      if (!res.ok) {
        pushToast(res.error || 'Failed to publish community post.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast('Posted to Campus Food Community!', 'success');
      return true;
    },
    [currentUser.hostelBlock, pushToast, refreshFromBackend, selectedCampusId]
  );

  const joinGroupPost = useCallback(
    async (postId: string): Promise<boolean> => {
      const res = await apiClient.joinCommunityPost(postId);
      if (!res.ok) {
        pushToast(res.error || 'Failed to join food group.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast('Joined campus food group!', 'success');
      return true;
    },
    [pushToast, refreshFromBackend]
  );

  const likeCommunityPost = useCallback(
    async (postId: string): Promise<boolean> => {
      const res = await apiClient.likeCommunityPost(postId);
      if (!res.ok) {
        pushToast(res.error || 'Could not update like.', 'error');
        return false;
      }
      await refreshFromBackend();
      return true;
    },
    [pushToast, refreshFromBackend]
  );

  const commentCommunityPost = useCallback(
    async (postId: string, text: string): Promise<boolean> => {
      const res = await apiClient.commentCommunityPost(postId, text);
      if (!res.ok) {
        pushToast(res.error || 'Could not post comment.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast('Comment added!', 'success');
      return true;
    },
    [pushToast, refreshFromBackend]
  );

  const reportCommunityPost = useCallback(
    async (postId: string, reason: string): Promise<boolean> => {
      const res = await apiClient.reportCommunityPost(postId, reason);
      if (!res.ok) {
        pushToast(res.error || 'Could not report post.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast('Post flagged for Campus Admin moderation.', 'info');
      return true;
    },
    [pushToast, refreshFromBackend]
  );

  const addGroupCartItem = useCallback(
    async (postId: string, menuItemId: string, quantity = 1): Promise<boolean> => {
      const res = await apiClient.addGroupCartItem(postId, menuItemId, quantity);
      if (!res.ok) {
        pushToast(res.error || 'Could not add dish to group cart.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast('Added your item to the shared group cart!', 'success');
      return true;
    },
    [pushToast, refreshFromBackend]
  );

  const checkoutGroupOrder = useCallback(
    async (postId: string): Promise<Order | null> => {
      const res = await apiClient.checkoutGroupOrder(postId);
      if (!res.ok || !res.data || res.data.orders.length === 0) {
        pushToast(res.error || 'Could not complete shared group order.', 'error');
        return null;
      }
      await refreshFromBackend();
      pushToast(`Shared group order placed (#${res.data.orders[0].id})!`, 'success');
      return res.data.orders[0];
    },
    [pushToast, refreshFromBackend]
  );

  const submitFoodReview = useCallback(
    async (input: {
      orderId: string;
      menuItemId: string;
      rating: number;
      restaurantRating?: number;
      comment: string;
      photoUrl?: string;
    }): Promise<FoodReview | null> => {
      const res = await apiClient.createReview(input);
      if (!res.ok || !res.data) {
        pushToast(res.error || 'Could not submit dish review.', 'error');
        return null;
      }
      await refreshFromBackend();
      pushToast('Thanks for rating! +15 Student Pass reward points added.', 'success');
      return res.data.review;
    },
    [pushToast, refreshFromBackend]
  );

  const editFoodReview = useCallback(
    async (
      reviewId: string,
      input: { rating: number; restaurantRating?: number; comment: string; photoUrl?: string }
    ): Promise<FoodReview | null> => {
      const res = await apiClient.updateReview(reviewId, input);
      if (!res.ok || !res.data) {
        pushToast(res.error || 'Could not update review.', 'error');
        return null;
      }
      await refreshFromBackend();
      pushToast('Review updated!', 'success');
      return res.data.review;
    },
    [pushToast, refreshFromBackend]
  );

  const replyFoodReview = useCallback(
    async (reviewId: string, reply: string): Promise<boolean> => {
      const res = await apiClient.replyReview(reviewId, reply);
      if (!res.ok) {
        pushToast(res.error || 'Could not publish partner reply.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast('Reply posted to customer review!', 'success');
      return true;
    },
    [pushToast, refreshFromBackend]
  );

  const reportFoodReview = useCallback(
    async (reviewId: string, reason: string): Promise<boolean> => {
      const res = await apiClient.reportReview(reviewId, reason);
      if (!res.ok) {
        pushToast(res.error || 'Could not report review.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast('Review flagged for moderation.', 'info');
      return true;
    },
    [pushToast, refreshFromBackend]
  );

  const moderateFoodReview = useCallback(
    async (reviewId: string, status: 'VISIBLE' | 'HIDDEN'): Promise<boolean> => {
      const res = await apiClient.moderateReview(reviewId, status);
      if (!res.ok) {
        pushToast(res.error || 'Could not moderate review.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast(`Review marked ${status}`, 'info');
      return true;
    },
    [pushToast, refreshFromBackend]
  );

  const voteOnPoll = useCallback(
    async (pollId: string, optionId: string): Promise<boolean> => {
      const res = await apiClient.votePoll(pollId, optionId);
      if (!res.ok) {
        pushToast(res.error || 'Failed to submit poll vote.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast('Vote recorded!', 'success');
      return true;
    },
    [pushToast, refreshFromBackend]
  );

  const createCommunityPoll = useCallback(
    async (question: string, options: string[]): Promise<boolean> => {
      const res = await apiClient.createPoll(question, options, selectedCampusId);
      if (!res.ok) {
        pushToast(res.error || 'Failed to launch community poll.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast('Campus food poll published!', 'success');
      return true;
    },
    [pushToast, refreshFromBackend, selectedCampusId]
  );

  const deleteCommunityPost = useCallback(
    async (postId: string): Promise<boolean> => {
      const res = await apiClient.deleteCommunityPost(postId);
      if (!res.ok) {
        pushToast(res.error || 'Not authorized to delete post.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast('Community post removed', 'info');
      return true;
    },
    [pushToast, refreshFromBackend]
  );

  const addManualExpense = useCallback(
    async (input: { title: string; amount: number; category: string }): Promise<boolean> => {
      const res = await apiClient.addBudgetExpense(input);
      if (!res.ok) {
        pushToast(res.error || 'Failed to log expense.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast(`Logged ₹${input.amount} canteen/mess expense`, 'success');
      return true;
    },
    [pushToast, refreshFromBackend]
  );

  const deleteManualExpense = useCallback(
    async (expenseId: string): Promise<boolean> => {
      const res = await apiClient.deleteBudgetExpense(expenseId);
      if (!res.ok) {
        pushToast(res.error || 'Failed to remove expense.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast('Expense removed', 'info');
      return true;
    },
    [pushToast, refreshFromBackend]
  );

  // ---------- PARTNER & ADMIN ----------

  const toggleMenuItemAvailability = useCallback(
    async (itemId: string): Promise<boolean> => {
      const target = ecosystem.menuItems.find((m) => m.id === itemId);
      if (!target) return false;
      const res = await apiClient.upsertMenuItem({ ...target, isAvailable: !target.isAvailable });
      if (!res.ok) {
        pushToast(res.error || 'Failed to toggle availability.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast('Updated item availability', 'info');
      return true;
    },
    [ecosystem.menuItems, pushToast, refreshFromBackend]
  );

  const updateMenuItemPrice = useCallback(
    async (itemId: string, price: number): Promise<boolean> => {
      const target = ecosystem.menuItems.find((m) => m.id === itemId);
      if (!target) return false;
      const res = await apiClient.upsertMenuItem({ ...target, price });
      if (!res.ok) {
        pushToast(res.error || 'Failed to update price.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast(`Updated item price to ₹${price}`, 'success');
      return true;
    },
    [ecosystem.menuItems, pushToast, refreshFromBackend]
  );

  const updateMenuItem = useCallback(
    async (itemId: string, patch: Partial<MenuItem>): Promise<boolean> => {
      const target = ecosystem.menuItems.find((m) => m.id === itemId);
      if (!target) return false;
      const res = await apiClient.upsertMenuItem({ ...target, ...patch, id: itemId });
      if (!res.ok) {
        pushToast(res.error || 'Failed to save menu item edits.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast('Updated menu item details', 'success');
      return true;
    },
    [ecosystem.menuItems, pushToast, refreshFromBackend]
  );

  const deleteMenuItem = useCallback(
    async (itemId: string): Promise<boolean> => {
      const res = await apiClient.deleteMenuItem(itemId);
      if (!res.ok) {
        pushToast(res.error || 'Failed to remove menu item.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast('Menu item removed', 'info');
      return true;
    },
    [pushToast, refreshFromBackend]
  );

  const addMenuItem = useCallback(
    async (item: Omit<MenuItem, 'id' | 'restaurantName' | 'campusId'>): Promise<boolean> => {
      const rest =
        ecosystem.restaurants.find((r) => r.id === item.restaurantId) || ecosystem.restaurants[0];
      const res = await apiClient.upsertMenuItem({
        ...item,
        restaurantId: rest.id,
        restaurantName: rest.name,
        campusId: rest.campusId,
      });
      if (!res.ok) {
        pushToast(res.error || 'Failed to add menu item.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast(`Added ${item.name} (₹${item.price}) to menu`, 'success');
      return true;
    },
    [ecosystem.restaurants, pushToast, refreshFromBackend]
  );

  const toggleRestaurantApproval = useCallback(
    async (restaurantId: string): Promise<boolean> => {
      const res = await apiClient.toggleRestaurantApproval(restaurantId);
      if (!res.ok) {
        pushToast(res.error || 'Only Platform Admins can change restaurant approval.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast('Updated restaurant approval status', 'info');
      return true;
    },
    [pushToast, refreshFromBackend]
  );

  const updateRestaurantProfile = useCallback(
    async (restaurantId: string, patch: Partial<Restaurant>): Promise<boolean> => {
      const res = await apiClient.updateRestaurant(restaurantId, patch);
      if (!res.ok) {
        pushToast(res.error || 'Failed to update kitchen profile.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast('Updated kitchen profile & pickup details', 'success');
      return true;
    },
    [pushToast, refreshFromBackend]
  );

  const registerRestaurantPartner = useCallback(
    async (input: {
      name: string;
      campusId: string;
      servedCampusIds?: string[];
      cuisines: string[];
      isPureVeg: boolean;
      pickupEstimate: string;
      priceForTwo: number;
      tagline: string;
      studentOfferBadge: string;
    }): Promise<boolean> => {
      const mergedServed = Array.from(
        new Set([input.campusId, ...(input.servedCampusIds || [])])
      );
      const res = await apiClient.onboardRestaurant({
        name: input.name,
        campusId: input.campusId,
        servedCampusIds: mergedServed,
        cuisines: input.cuisines.length > 0 ? input.cuisines : ['Indian Meals'],
        deliveryEstimate: '20–28 mins (Demo)',
        pickupEstimate: input.pickupEstimate.trim() || '12 mins pickup',
        isPureVeg: input.isPureVeg,
        priceForTwo: Number(input.priceForTwo) || 180,
        studentOfferBadge: input.studentOfferBadge.trim() || 'Student Launch Offer',
        imageUrl: '/src/assets/images/hero_indian_feast_1796737861655.jpg',
        tagline: input.tagline.trim() || 'Campus partner kitchen.',
      });
      if (!res.ok) {
        pushToast(res.error || 'Failed to register partner kitchen.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast(`Kitchen "${input.name}" submitted! Pending Platform Admin approval.`, 'success');
      return true;
    },
    [pushToast, refreshFromBackend]
  );

  const verifyStudentAccount = useCallback(
    async (userId: string, status: 'SIMULATED_VERIFIED' | 'PENDING'): Promise<boolean> => {
      const res = await apiClient.toggleStudentVerification(userId, status);
      if (!res.ok) {
        pushToast(res.error || 'Failed to update student verification.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast(`Student verification updated to ${status.replace(/_/g, ' ')}`, 'success');
      return true;
    },
    [pushToast, refreshFromBackend]
  );

  const updateUserRole = useCallback(
    async (userId: string, role: UserRole): Promise<boolean> => {
      const res = await apiClient.updateUserRole(userId, role);
      if (!res.ok) {
        pushToast(res.error || 'Only Platform Admins can update roles.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast(`Updated user role to ${role.replace(/_/g, ' ')}`, 'info');
      return true;
    },
    [pushToast, refreshFromBackend]
  );

  const addCampus = useCallback(
    async (campus: Omit<Campus, 'id' | 'activeStudents'>): Promise<boolean> => {
      const res = await apiClient.createCampus({ ...campus, activeStudents: 450 });
      if (!res.ok) {
        pushToast(res.error || 'Only Platform Admins can add campuses.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast(`Added campus ${campus.collegeName}`, 'success');
      return true;
    },
    [pushToast, refreshFromBackend]
  );

  const addCampusLocation = useCallback(
    async (campusId: string, kind: 'hostels' | 'pickupHubs', value: string): Promise<boolean> => {
      const res = await apiClient.addCampusLocation(campusId, kind, value);
      if (!res.ok) {
        pushToast(res.error || 'Failed to update campus locations.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast(`Added ${value} to campus ${kind === 'hostels' ? 'hostels' : 'pickup hubs'}`, 'success');
      return true;
    },
    [pushToast, refreshFromBackend]
  );

  const createCampaign = useCallback(
    async (input: {
      title: string;
      description: string;
      campusId: string;
      couponCode?: string;
    }): Promise<boolean> => {
      const res = await apiClient.createCampaign(input);
      if (!res.ok) {
        pushToast(res.error || 'Only Platform Admins may launch campaigns.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast(`Launched campaign "${input.title}"`, 'success');
      return true;
    },
    [pushToast, refreshFromBackend]
  );

  const toggleCampaignStatus = useCallback(
    async (campaignId: string): Promise<boolean> => {
      const res = await apiClient.toggleCampaign(campaignId);
      if (!res.ok) {
        pushToast(res.error || 'Failed to update campaign status.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast('Updated campaign status', 'info');
      return true;
    },
    [pushToast, refreshFromBackend]
  );

  const createSupportTicket = useCallback(
    async (input: {
      category: SupportTicket['category'];
      subject: string;
      message: string;
      orderId?: string;
    }): Promise<boolean> => {
      const res = await apiClient.createSupportTicket(input);
      if (!res.ok || !res.data) {
        pushToast(res.error || 'Failed to submit support ticket.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast(`Support ticket #${res.data.ticket.id} submitted`, 'success');
      return true;
    },
    [pushToast, refreshFromBackend]
  );

  const resolveSupportTicket = useCallback(
    async (ticketId: string): Promise<boolean> => {
      const res = await apiClient.toggleSupportTicket(ticketId);
      if (!res.ok) {
        pushToast(res.error || 'Only Campus Admins may update support tickets.', 'error');
        return false;
      }
      await refreshFromBackend();
      pushToast('Updated support ticket status', 'info');
      return true;
    },
    [pushToast, refreshFromBackend]
  );

  const markNotificationRead = useCallback(async () => {
    await apiClient.markAllNotificationsRead();
    await refreshFromBackend();
  }, [refreshFromBackend]);

  const markAllNotificationsRead = useCallback(async () => {
    const res = await apiClient.markAllNotificationsRead();
    if (!res.ok) {
      pushToast(res.error || 'Could not update notifications.', 'error');
      return;
    }
    await refreshFromBackend();
  }, [pushToast, refreshFromBackend]);

  const resetDemoData = useCallback(async () => {
    attemptedExpireIdsRef.current.clear();
    const res = await apiClient.resetDemoEcosystem();
    if (res.ok) {
      await refreshFromBackend();
      pushToast('Demo ecosystem reset to fresh seeded state', 'info');
    } else {
      pushToast(res.error || 'Demo reset unavailable in current mode.', 'error');
    }
  }, [pushToast, refreshFromBackend]);

  const value: AppContextValue = {
    currentPath,
    navigate,
    ecosystem,
    demoAccounts,
    isLoading,
    backendMode: mongoConnected ? 'MONGODB_LIVE' : 'LOCAL_DEMO',
    backendHealth,
    realtimeConnected,
    refreshBackendHealth,
    isDemoModeEnabled,
    currentUser,
    authUser,
    authReady,
    isAuthenticated: Boolean(authUser),
    pendingRedirectPath,
    setPendingRedirectPath,
    selectedCampusId,
    setSelectedCampusId,
    selectedCampus,
    searchQuery,
    setSearchQuery,
    cart,
    addToCart,
    updateCartQty,
    clearCart,
    cartSubtotal,
    cartCount,
    recentlyViewedIds,
    recordRecentlyViewed,
    pendingCouponCode,
    setPendingCouponCode,
    toasts,
    pushToast,
    demoModalOpen,
    setDemoModalOpen,
    openDemoModal: () => setDemoModalOpen(true),
    switchDemoUser,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendPhoneOtp,
    verifyPhoneOtp,
    sendPasswordReset,
    updatePassword,
    resendVerificationEmail,
    logout,
    updateCurrentUserProfile,
    changeAccountPassword,
    logoutAllDevices,
    requestAccountDeletion,
    validateCoupon,
    placeOrder,
    updateOrderStatus,
    cancelOrder,
    redeemRewardPoints,
    claimReferralBonus,
    createCoupon,
    findCompatibleCravings,
    createCraving,
    joinCraving,
    leaveCraving,
    createFoodDrop,
    confirmFoodDropOrder,
    advanceFoodDropPrepStage,
    simulateExpireDrop,
    completeFoodDrop,
    createCommunityPost,
    joinGroupPost,
    likeCommunityPost,
    commentCommunityPost,
    reportCommunityPost,
    addGroupCartItem,
    checkoutGroupOrder,
    submitFoodReview,
    editFoodReview,
    replyFoodReview,
    reportFoodReview,
    moderateFoodReview,
    voteOnPoll,
    createCommunityPoll,
    deleteCommunityPost,
    addManualExpense,
    deleteManualExpense,
    toggleMenuItemAvailability,
    updateMenuItemPrice,
    updateMenuItem,
    deleteMenuItem,
    addMenuItem,
    toggleRestaurantApproval,
    updateRestaurantProfile,
    registerRestaurantPartner,
    verifyStudentAccount,
    updateUserRole,
    createCampaign,
    toggleCampaignStatus,
    createSupportTicket,
    resolveSupportTicket,
    addCampus,
    addCampusLocation,
    markNotificationRead,
    markAllNotificationsRead,
    resetDemoData,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
