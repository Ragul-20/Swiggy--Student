import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Database,
  ExternalLink,
  HelpCircle,
  KeyRound,
  LogOut,
  MailCheck,
  MapPin,
  RefreshCw,
  Server,
  Settings,
  ShieldCheck,
  Sparkles,
  Store,
  Trash2,
  Users,
  Utensils,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  apiClient,
  type ActiveSessionSummary,
  type McpStatusPayload,
} from '../lib/api.ts';
import type { NotificationPreferences, SupportTicket } from '../types/swiggy.ts';

export const CampusSelectionPage: React.FC = () => {
  const { ecosystem, selectedCampusId, setSelectedCampusId, navigate } = useApp();

  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-[#FC4C02]">Campus Hubs</p>
        <h1 className="font-display text-3xl font-extrabold text-[#242424] mt-1">
          Select Your College Campus
        </h1>
        <p className="text-sm text-[#686868] mt-1">
          All restaurants, Campus Crave demand pools, community polls, and pickup hubs scope automatically to your active campus.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {ecosystem.campuses.map((campus) => {
          const isSelected = campus.id === selectedCampusId;
          const restCount = ecosystem.restaurants.filter(
            (r) => r.approved && (r.servedCampusIds.includes(campus.id) || r.campusId === campus.id)
          ).length;
          const dropCount = ecosystem.foodDrops.filter((d) => d.campusId === campus.id).length;
          const cravingCount = ecosystem.cravings.filter((c) => c.campusId === campus.id).length;

          return (
            <div
              key={campus.id}
              className={`bg-white rounded-[24px] p-6 border shadow-sm flex flex-col justify-between space-y-5 ${
                isSelected ? 'border-[#FC4C02] ring-2 ring-[#FC4C02]/15' : 'border-black/8'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#FC4C02]">
                    <MapPin size={14} /> {campus.city}
                  </span>
                  {isSelected && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#FFF0E8] text-[#FC4C02] text-[11px] font-bold">
                      Active Campus
                    </span>
                  )}
                </div>
                <h2 className="font-display text-xl font-extrabold text-[#242424] mt-2">
                  {campus.collegeName}
                </h2>
                <p className="text-xs text-[#686868] mt-0.5">{campus.campusName}</p>

                <div className="grid grid-cols-3 gap-2 mt-4 text-center tabular-nums">
                  <div className="p-2.5 rounded-xl bg-[#FFF8F4]">
                    <p className="text-[10px] text-[#686868]">Students</p>
                    <p className="font-extrabold text-sm">{campus.activeStudents}</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#FFF8F4]">
                    <p className="text-[10px] text-[#686868]">Kitchens</p>
                    <p className="font-extrabold text-sm">{restCount}</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#FFF8F4]">
                    <p className="text-[10px] text-[#686868]">Crave Live</p>
                    <p className="font-extrabold text-sm text-[#FC4C02]">{dropCount + cravingCount}</p>
                  </div>
                </div>

                <div className="mt-4 space-y-1 text-xs text-[#686868]">
                  <p>
                    <strong className="text-[#242424]">Pickup Hubs:</strong> {campus.pickupHubs.join(', ')}
                  </p>
                  <p>
                    <strong className="text-[#242424]">Hostels:</strong> {campus.hostels.join(', ')}
                  </p>
                </div>
              </div>

              <button
                onClick={() => {
                  setSelectedCampusId(campus.id);
                  navigate('/discover');
                }}
                className={`w-full py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-[#242424] text-white'
                    : 'bg-[#FC4C02] hover:bg-[#E9440A] text-white'
                }`}
              >
                {isSelected ? 'Explore Campus Food →' : `Switch to ${campus.collegeName}`}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const NotificationsPage: React.FC = () => {
  const { ecosystem, currentUser, selectedCampusId, markNotificationRead, markAllNotificationsRead, navigate } = useApp();
  const [filter, setFilter] = useState<'ALL' | 'UNREAD'>('ALL');

  const visible = ecosystem.notifications.filter(
    (n) =>
      (n.userId === 'ALL' || n.userId === currentUser.id) &&
      (n.campusId === selectedCampusId || n.campusId === 'ALL') &&
      (filter === 'ALL' || !n.read)
  );

  return (
    <div className="max-w-[880px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#FC4C02]">Campus Alerts</p>
          <h1 className="font-display text-3xl font-extrabold text-[#242424] mt-1">Notifications</h1>
          <p className="text-sm text-[#686868] mt-1">
            Live Campus Crave deal activations, order status updates, and Student Pass verification alerts.
          </p>
        </div>
        <button
          onClick={markAllNotificationsRead}
          className="px-4 py-2 rounded-xl bg-[#FFF0E8] text-[#FC4C02] text-xs font-bold cursor-pointer"
        >
          Mark All Read
        </button>
      </div>

      <div className="flex gap-2">
        {(['ALL', 'UNREAD'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setFilter(t)}
            className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              filter === t ? 'bg-[#242424] text-white' : 'bg-white text-[#686868] border border-black/8'
            }`}
          >
            {t === 'ALL' ? 'All Alerts' : 'Unread Only'}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="bg-white rounded-[24px] p-10 text-center border border-black/5">
          <Bell size={26} className="mx-auto text-[#FC4C02] mb-2" />
          <p className="font-bold text-sm">You&apos;re all caught up!</p>
          <p className="text-xs text-[#686868] mt-1">New Food Drops and order updates appear here in real time.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((n) => (
            <div
              key={n.id}
              onClick={() => markNotificationRead(n.id)}
              className={`bg-white rounded-[20px] p-5 border shadow-xs cursor-pointer transition-all flex items-start justify-between gap-4 ${
                n.read ? 'border-black/5 opacity-80' : 'border-[#FC4C02]/40 bg-[#FFF8F4]'
              }`}
            >
              <div>
                <div className="flex items-center gap-2">
                  {!n.read && <span className="w-2 h-2 rounded-full bg-[#FC4C02]" />}
                  <h3 className="font-bold text-sm text-[#242424]">{n.title}</h3>
                </div>
                <p className="text-xs text-[#686868] mt-1 leading-relaxed">{n.message}</p>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  navigate(n.title.toLowerCase().includes('order') ? '/orders' : '/campus-crave');
                }}
                className="text-xs font-bold text-[#FC4C02] hover:underline shrink-0 cursor-pointer"
              >
                Open →
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const COMMON_ALLERGIES = ['Peanuts', 'Dairy', 'Gluten', 'Soy', 'Shellfish', 'Egg', 'Tree Nuts'];
const CUISINE_OPTIONS = [
  'South Indian',
  'Biryani',
  'North Indian',
  'Chinese & Momos',
  'Street Food & Chaat',
  'Burgers & Pizza',
  'Healthy Bowls',
  'Beverages & Chai',
];

export const SettingsPage: React.FC = () => {
  const {
    currentUser,
    backendMode,
    backendHealth,
    realtimeConnected,
    refreshBackendHealth,
    updateCurrentUserProfile,
    changeAccountPassword,
    logoutAllDevices,
    requestAccountDeletion,
    resetDemoData,
    navigate,
  } = useApp();

  // Preferences state
  const [dietaryPreference, setDietaryPreference] = useState(currentUser.dietaryPreference || 'ALL');
  const [allergies, setAllergies] = useState<string[]>(currentUser.allergies || []);
  const [customAllergy, setCustomAllergy] = useState('');
  const [favoriteCuisines, setFavoriteCuisines] = useState<string[]>(currentUser.favoriteCuisines || []);
  const [dailyBudget, setDailyBudget] = useState<number>(currentUser.dailyBudget ?? 150);
  const [weeklyBudget, setWeeklyBudget] = useState<number>(currentUser.weeklyBudget || 700);
  const [monthlyBudget, setMonthlyBudget] = useState<number>(currentUser.monthlyBudget || 2800);
  const [alertPct, setAlertPct] = useState<number>(currentUser.budgetAlertThreshold || 80);
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>(
    currentUser.notificationPreferences || {
      orderUpdates: currentUser.notificationsEnabled ?? true,
      campusCraveAlerts: currentUser.notificationsEnabled ?? true,
      budgetAlerts: currentUser.notificationsEnabled ?? true,
      communityNotifications: currentUser.notificationsEnabled ?? true,
      promotionalNotifications: false,
    }
  );
  const [hostelBlock, setHostelBlock] = useState(currentUser.hostelBlock || '');
  const [collegeIdNumber, setCollegeIdNumber] = useState(currentUser.collegeIdNumber || '');
  const [partnerAutoAccept, setPartnerAutoAccept] = useState(
    Boolean(currentUser.partnerAutoAcceptOrders)
  );
  const [adminDigest, setAdminDigest] = useState(currentUser.adminDigestEnabled ?? true);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsFeedback, setPrefsFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Account & Security state
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [changingPw, setChangingPw] = useState(false);
  const [pwFeedback, setPwFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [verifyTokenInput, setVerifyTokenInput] = useState('');
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyMessage, setVerifyMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  const [sessions, setSessions] = useState<ActiveSessionSummary[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [revokingAll, setRevokingAll] = useState(false);
  const [showRevokeAllConfirm, setShowRevokeAllConfirm] = useState(false);

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [submittingDelete, setSubmittingDelete] = useState(false);

  // Backend health, MCP, and Admin reset confirmation state
  const [mcpStatus, setMcpStatus] = useState<McpStatusPayload | null>(null);
  const [verifyingMcp, setVerifyingMcp] = useState(false);
  const [refreshingHealth, setRefreshingHealth] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [resettingDemo, setResettingDemo] = useState(false);

  useEffect(() => {
    setDietaryPreference(currentUser.dietaryPreference || 'ALL');
    setAllergies(currentUser.allergies || []);
    setFavoriteCuisines(currentUser.favoriteCuisines || []);
    setDailyBudget(currentUser.dailyBudget ?? 150);
    setWeeklyBudget(currentUser.weeklyBudget || 700);
    setMonthlyBudget(currentUser.monthlyBudget || 2800);
    setAlertPct(currentUser.budgetAlertThreshold || 80);
    setNotifPrefs(
      currentUser.notificationPreferences || {
        orderUpdates: currentUser.notificationsEnabled ?? true,
        campusCraveAlerts: currentUser.notificationsEnabled ?? true,
        budgetAlerts: currentUser.notificationsEnabled ?? true,
        communityNotifications: currentUser.notificationsEnabled ?? true,
        promotionalNotifications: false,
      }
    );
    setHostelBlock(currentUser.hostelBlock || '');
    setCollegeIdNumber(currentUser.collegeIdNumber || '');
    setPartnerAutoAccept(Boolean(currentUser.partnerAutoAcceptOrders));
    setAdminDigest(currentUser.adminDigestEnabled ?? true);
  }, [currentUser]);

  const loadSessions = useCallback(async () => {
    setLoadingSessions(true);
    try {
      const res = await apiClient.getActiveSessions();
      if (res.ok && res.data) {
        setSessions(res.data.sessions);
      }
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  const loadMcpStatus = useCallback(async (verify = false) => {
    if (verify) setVerifyingMcp(true);
    try {
      const res = await apiClient.getMcpStatus(verify);
      if (res.ok && res.data) {
        setMcpStatus(res.data);
      }
    } finally {
      if (verify) setVerifyingMcp(false);
    }
  }, []);

  useEffect(() => {
    void refreshBackendHealth();
    void loadMcpStatus(false);
    void loadSessions();
  }, [currentUser.id, loadMcpStatus, loadSessions, refreshBackendHealth]);

  const toggleAllergy = (item: string) => {
    setAllergies((prev) => (prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]));
  };

  const handleAddCustomAllergy = () => {
    const clean = customAllergy.trim();
    if (!clean) return;
    if (!allergies.some((a) => a.toLowerCase() === clean.toLowerCase())) {
      setAllergies((prev) => [...prev, clean.slice(0, 40)]);
    }
    setCustomAllergy('');
  };

  const toggleCuisine = (cuisine: string) => {
    setFavoriteCuisines((prev) =>
      prev.includes(cuisine) ? prev.filter((x) => x !== cuisine) : [...prev, cuisine]
    );
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setPrefsFeedback(null);
    if (currentUser.role === 'STUDENT') {
      if (dailyBudget < 50 || weeklyBudget < 100 || monthlyBudget < 400) {
        setPrefsFeedback({
          type: 'error',
          text: 'Budgets must be at least ₹50/day, ₹100/week, and ₹400/month.',
        });
        return;
      }
      if (weeklyBudget < dailyBudget || monthlyBudget < weeklyBudget) {
        setPrefsFeedback({
          type: 'error',
          text: 'Weekly budget must be ≥ daily budget, and monthly budget ≥ weekly budget.',
        });
        return;
      }
    }

    setSavingPrefs(true);
    try {
      const result = await updateCurrentUserProfile({
        dietaryPreference,
        allergies,
        favoriteCuisines,
        dailyBudget: Number(dailyBudget),
        weeklyBudget: Number(weeklyBudget),
        monthlyBudget: Number(monthlyBudget),
        budgetAlertThreshold: Number(alertPct),
        notificationPreferences: notifPrefs,
        notificationsEnabled: Object.values(notifPrefs).some(Boolean),
        hostelBlock: hostelBlock.trim() || undefined,
        collegeIdNumber: collegeIdNumber.trim() || undefined,
        partnerAutoAcceptOrders: partnerAutoAccept,
        adminDigestEnabled: adminDigest,
      });
      if (result.ok) {
        setPrefsFeedback({
          type: 'success',
          text:
            backendMode === 'MONGODB_LIVE'
              ? 'Settings saved to MongoDB Atlas.'
              : 'Settings saved to active workspace.',
        });
      } else {
        setPrefsFeedback({ type: 'error', text: result.error || 'Could not save settings.' });
      }
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwFeedback(null);
    if (newPw.length < 6) {
      setPwFeedback({ type: 'error', text: 'New password must be at least 6 characters.' });
      return;
    }
    if (newPw !== confirmPw) {
      setPwFeedback({ type: 'error', text: 'New password and confirmation do not match.' });
      return;
    }
    setChangingPw(true);
    try {
      const res = await changeAccountPassword(currentPw, newPw);
      if (res.ok) {
        setCurrentPw('');
        setNewPw('');
        setConfirmPw('');
        setPwFeedback({
          type: 'success',
          text: 'Password updated. Older sessions were revoked cleanly.',
        });
        await loadSessions();
      } else {
        setPwFeedback({ type: 'error', text: res.error || 'Could not update password.' });
      }
    } finally {
      setChangingPw(false);
    }
  };

  const handleRequestEmailVerify = async () => {
    setVerifyBusy(true);
    setVerifyMessage(null);
    try {
      const res = await apiClient.verifyEmailRequest();
      if (!res.ok || !res.data) {
        setVerifyMessage({ type: 'error', text: res.error || 'Could not request email verification.' });
        return;
      }
      if (res.data.verificationToken) {
        setVerifyTokenInput(res.data.verificationToken);
        setVerifyMessage({
          type: 'info',
          text: 'Verification token generated for local dev testing. Click Verify Email to complete.',
        });
      } else {
        setVerifyMessage({
          type: 'info',
          text: res.data.message || 'Verification requested. Check your campus email inbox.',
        });
      }
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleSubmitEmailVerify = async () => {
    if (!verifyTokenInput.trim()) return;
    setVerifyBusy(true);
    setVerifyMessage(null);
    try {
      const res = await apiClient.verifyEmail(verifyTokenInput.trim());
      if (!res.ok || !res.data) {
        setVerifyMessage({ type: 'error', text: res.error || 'Verification token invalid or expired.' });
        return;
      }
      await updateCurrentUserProfile({});
      setVerifyTokenInput('');
      setVerifyMessage({ type: 'success', text: 'Email verified successfully.' });
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleRefreshHealth = async () => {
    setRefreshingHealth(true);
    try {
      await refreshBackendHealth();
    } finally {
      setRefreshingHealth(false);
    }
  };

  const handleConfirmResetDemo = async () => {
    setResettingDemo(true);
    try {
      await resetDemoData();
      setShowResetConfirm(false);
    } finally {
      setResettingDemo(false);
    }
  };

  const handleSubmitDeletionRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deleteConfirmText.trim() !== 'DELETE') return;
    setSubmittingDelete(true);
    try {
      const res = await requestAccountDeletion(deleteReason);
      if (res.ok) {
        setShowDeleteModal(false);
        setDeleteConfirmText('');
        setDeleteReason('');
      }
    } finally {
      setSubmittingDelete(false);
    }
  };

  const canResetDemo =
    currentUser.role === 'PLATFORM_ADMIN' && Boolean(backendHealth?.demoModeEnabled);

  const mongoStatus = backendHealth
    ? backendHealth.mongoConnected
      ? { label: 'Connected', tone: 'text-[#16A36A] bg-[#ECFDF5]' }
      : backendHealth.mongoConfigured
        ? { label: 'Configured (Unreachable · Demo Fallback)', tone: 'text-amber-700 bg-amber-50' }
        : { label: 'Not Configured (Local Demo)', tone: 'text-[#686868] bg-black/5' }
    : { label: 'Checking...', tone: 'text-[#686868] bg-black/5' };

  const redisStatus = backendHealth
    ? backendHealth.redisConnected
      ? { label: 'Connected', tone: 'text-[#16A36A] bg-[#ECFDF5]' }
      : backendHealth.redisConfigured
        ? { label: 'Configured (In-Memory Fallback)', tone: 'text-amber-700 bg-amber-50' }
        : { label: 'Not Configured (In-Memory)', tone: 'text-[#686868] bg-black/5' }
    : { label: 'Checking...', tone: 'text-[#686868] bg-black/5' };

  const roleSubtitle =
    currentUser.role === 'RESTAURANT_PARTNER'
      ? 'Partner Preferences, Security & Integrations'
      : currentUser.role === 'CAMPUS_ADMIN' || currentUser.role === 'PLATFORM_ADMIN'
        ? 'Administrator Preferences, Security & System Health'
        : 'Food Preferences, Notifications, Security & Integrations';

  return (
    <div className="max-w-[980px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#FC4C02]">
            {roleSubtitle}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#242424] mt-1 flex items-center gap-2">
            <Settings size={24} className="text-[#FC4C02]" /> Account Settings
          </h1>
        </div>
        <span className="self-start sm:self-auto px-3 py-1.5 rounded-full bg-[#FFF0E8] text-[#FC4C02] text-xs font-bold">
          {currentUser.role.replace(/_/g, ' ')} · {currentUser.email}
        </span>
      </div>

      {/* Main Preferences Form: Food, Budget, Notifications & Role Settings */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-white rounded-[24px] p-5 sm:p-6 border border-black/8 shadow-sm space-y-6"
      >
        {/* 1. Food Preferences */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-[#242424] flex items-center gap-2">
              <Utensils size={18} className="text-[#FC4C02]" /> Food &amp; Dietary Preferences
            </h2>
            <button
              type="button"
              onClick={() => navigate('/onboarding')}
              className="text-xs font-bold text-[#FC4C02] hover:underline cursor-pointer"
            >
              Open Campus Onboarding →
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#686868] mb-1.5">
                Dietary Preference
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['ALL', 'VEG', 'NON_VEG'] as const).map((pref) => (
                  <button
                    key={pref}
                    type="button"
                    onClick={() => setDietaryPreference(pref)}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                      dietaryPreference === pref
                        ? 'bg-[#FFF0E8] border-[#FC4C02] text-[#FC4C02]'
                        : 'bg-[#FFF8F4] border-black/8 text-[#242424]'
                    }`}
                  >
                    {pref === 'ALL' ? 'All Food' : pref === 'VEG' ? 'Pure Veg' : 'Non-Veg'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#686868] mb-1.5">
                Food Allergies (Excluded in AI Picks)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {COMMON_ALLERGIES.map((al) => {
                  const active = allergies.includes(al);
                  return (
                    <button
                      key={al}
                      type="button"
                      onClick={() => toggleAllergy(al)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                        active
                          ? 'bg-red-50 border-red-300 text-red-700'
                          : 'bg-[#FFF8F4] border-black/8 text-[#686868]'
                      }`}
                    >
                      {active ? '✕ ' : '+ '}
                      {al}
                    </button>
                  );
                })}
              </div>
              <div className="mt-2 flex gap-2">
                <input
                  type="text"
                  value={customAllergy}
                  onChange={(e) => setCustomAllergy(e.target.value)}
                  placeholder="Add custom allergy..."
                  maxLength={40}
                  className="flex-1 px-3 py-1.5 rounded-xl border border-black/15 text-xs focus:outline-none focus:border-[#FC4C02]"
                />
                <button
                  type="button"
                  onClick={handleAddCustomAllergy}
                  className="px-3 py-1.5 rounded-xl bg-black/5 hover:bg-black/10 text-xs font-bold cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#686868] mb-1.5">
              Favourite Cuisines
            </label>
            <div className="flex flex-wrap gap-2">
              {CUISINE_OPTIONS.map((cuisine) => {
                const selected = favoriteCuisines.includes(cuisine);
                return (
                  <button
                    key={cuisine}
                    type="button"
                    onClick={() => toggleCuisine(cuisine)}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                      selected
                        ? 'bg-[#FFF0E8] border-[#FC4C02] text-[#FC4C02]'
                        : 'bg-[#FFF8F4] border-black/8 text-[#242424]'
                    }`}
                  >
                    {selected ? '✓ ' : ''}
                    {cuisine}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 2. Budget Preferences */}
        <div className="pt-5 border-t border-black/8 space-y-4">
          <h2 className="font-display text-lg font-bold text-[#242424]">
            Budget Limits &amp; Alerts
          </h2>
          {currentUser.role === 'STUDENT' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#686868] mb-1">
                  Daily Budget (₹)
                </label>
                <input
                  type="number"
                  min={50}
                  max={5000}
                  value={dailyBudget}
                  onChange={(e) => setDailyBudget(Number(e.target.value))}
                  className="w-full px-3.5 py-2 rounded-xl border border-black/15 text-sm font-bold tabular-nums focus:outline-none focus:border-[#FC4C02]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#686868] mb-1">
                  Weekly Budget (₹)
                </label>
                <input
                  type="number"
                  min={100}
                  max={20000}
                  value={weeklyBudget}
                  onChange={(e) => setWeeklyBudget(Number(e.target.value))}
                  className="w-full px-3.5 py-2 rounded-xl border border-black/15 text-sm font-bold tabular-nums focus:outline-none focus:border-[#FC4C02]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#686868] mb-1">
                  Monthly Budget (₹)
                </label>
                <input
                  type="number"
                  min={400}
                  max={80000}
                  value={monthlyBudget}
                  onChange={(e) => setMonthlyBudget(Number(e.target.value))}
                  className="w-full px-3.5 py-2 rounded-xl border border-black/15 text-sm font-bold tabular-nums focus:outline-none focus:border-[#FC4C02]"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-[#242424] mb-1.5">
              Smart Budget Alert Threshold ({alertPct}%)
            </label>
            <input
              type="range"
              min={50}
              max={95}
              step={5}
              value={alertPct}
              onChange={(e) => setAlertPct(Number(e.target.value))}
              className="w-full accent-[#FC4C02]"
            />
          </div>
        </div>

        {/* 3. Notification Preferences */}
        <div className="pt-5 border-t border-black/8 space-y-3">
          <h2 className="font-display text-lg font-bold text-[#242424] flex items-center gap-2">
            <Bell size={18} className="text-[#FC4C02]" /> Notification Preferences
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(
              [
                { key: 'orderUpdates', label: 'Order updates & delivery slot splits' },
                { key: 'campusCraveAlerts', label: 'Campus Crave drops & threshold alerts' },
                { key: 'budgetAlerts', label: 'Smart Student Budget threshold alerts' },
                { key: 'communityNotifications', label: 'Campus community posts, polls & group orders' },
                { key: 'promotionalNotifications', label: 'Promotional student deals & coupons' },
              ] as const
            ).map((item) => (
              <label
                key={item.key}
                className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#FFF8F4] border border-black/5 cursor-pointer"
              >
                <span className="text-xs font-semibold text-[#242424]">{item.label}</span>
                <input
                  type="checkbox"
                  checked={notifPrefs[item.key]}
                  onChange={(e) =>
                    setNotifPrefs((prev) => ({ ...prev, [item.key]: e.target.checked }))
                  }
                  className="accent-[#FC4C02] w-4 h-4 shrink-0"
                />
              </label>
            ))}
          </div>
        </div>

        {/* 4. Role-Specific Settings */}
        <div className="pt-5 border-t border-black/8 space-y-3">
          <h2 className="font-display text-lg font-bold text-[#242424]">
            Role-Specific Settings ({currentUser.role.replace(/_/g, ' ')})
          </h2>
          {currentUser.role === 'STUDENT' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#686868] mb-1">
                  Hostel Block / Default Drop Point
                </label>
                <input
                  type="text"
                  value={hostelBlock}
                  onChange={(e) => setHostelBlock(e.target.value)}
                  placeholder="e.g. Cauvery Hostel"
                  className="w-full px-3.5 py-2 rounded-xl border border-black/15 text-sm focus:outline-none focus:border-[#FC4C02]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#686868] mb-1">
                  College ID Reference
                </label>
                <input
                  type="text"
                  value={collegeIdNumber}
                  onChange={(e) => setCollegeIdNumber(e.target.value)}
                  placeholder="e.g. IITM24CS042"
                  className="w-full px-3.5 py-2 rounded-xl border border-black/15 text-sm focus:outline-none focus:border-[#FC4C02]"
                />
              </div>
            </div>
          )}

          {currentUser.role === 'RESTAURANT_PARTNER' && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-[#FFF8F4] border border-black/5">
              <label className="flex items-center gap-2.5 text-xs font-bold text-[#242424] cursor-pointer">
                <input
                  type="checkbox"
                  checked={partnerAutoAccept}
                  onChange={(e) => setPartnerAutoAccept(e.target.checked)}
                  className="accent-[#FC4C02] w-4 h-4"
                />
                Auto-confirm incoming Campus Crave batch orders when slot opens
              </label>
              <button
                type="button"
                onClick={() => navigate('/restaurant/dashboard')}
                className="text-xs font-bold text-[#FC4C02] hover:underline cursor-pointer shrink-0"
              >
                Open Kitchen Dashboard →
              </button>
            </div>
          )}

          {(currentUser.role === 'CAMPUS_ADMIN' || currentUser.role === 'PLATFORM_ADMIN') && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-[#FFF8F4] border border-black/5">
              <label className="flex items-center gap-2.5 text-xs font-bold text-[#242424] cursor-pointer">
                <input
                  type="checkbox"
                  checked={adminDigest}
                  onChange={(e) => setAdminDigest(e.target.checked)}
                  className="accent-[#FC4C02] w-4 h-4"
                />
                Receive daily moderation, student verification &amp; audit summary digest
              </label>
              <button
                type="button"
                onClick={() =>
                  navigate(currentUser.role === 'PLATFORM_ADMIN' ? '/admin' : '/campus-admin')
                }
                className="text-xs font-bold text-[#FC4C02] hover:underline cursor-pointer shrink-0"
              >
                Open Admin Console →
              </button>
            </div>
          )}
        </div>

        {prefsFeedback && (
          <div
            className={`p-3 rounded-xl text-xs font-bold ${
              prefsFeedback.type === 'success'
                ? 'bg-[#ECFDF5] text-[#16A36A]'
                : 'bg-red-50 text-red-600'
            }`}
          >
            {prefsFeedback.text}
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={savingPrefs}
            className="px-5 py-2.5 rounded-xl bg-[#FC4C02] hover:bg-[#E9440A] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            {savingPrefs ? 'Saving Settings...' : 'Save Settings'}
          </button>
          <button
            type="button"
            onClick={() => navigate('/profile')}
            className="px-5 py-2.5 rounded-xl bg-[#FFF0E8] text-[#FC4C02] text-xs font-bold cursor-pointer"
          >
            View Profile
          </button>
        </div>
      </form>

      {/* 5. Account & Security */}
      <div className="bg-white rounded-[24px] p-5 sm:p-6 border border-black/8 shadow-sm space-y-6">
        <h2 className="font-display text-lg font-bold text-[#242424] flex items-center gap-2">
          <KeyRound size={18} className="text-[#FC4C02]" /> Account &amp; Security
        </h2>

        {/* Email Verification */}
        <div className="p-4 rounded-2xl bg-[#FFF8F4] border border-black/5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[#242424] flex items-center gap-1.5">
                <MailCheck size={15} className="text-[#FC4C02]" /> Email Verification ({currentUser.email})
              </p>
              <p className="text-[11px] text-[#686868] mt-0.5">
                {backendHealth?.resendConfigured
                  ? 'Transactional email verification is enabled.'
                  : 'Email provider is not active in local mode; verification tokens can be tested inline.'}
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                currentUser.emailVerified
                  ? 'bg-[#ECFDF5] text-[#16A36A]'
                  : 'bg-amber-50 text-amber-700'
              }`}
            >
              {currentUser.emailVerified ? 'Verified' : 'Unverified'}
            </span>
          </div>

          {!currentUser.emailVerified && (
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                disabled={verifyBusy}
                onClick={() => void handleRequestEmailVerify()}
                className="px-3.5 py-2 rounded-xl bg-white border border-black/15 text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                Request Verification
              </button>
              <input
                type="text"
                value={verifyTokenInput}
                onChange={(e) => setVerifyTokenInput(e.target.value)}
                placeholder="Paste verification token"
                className="flex-1 px-3 py-2 rounded-xl border border-black/15 text-xs bg-white"
              />
              <button
                type="button"
                disabled={verifyBusy || !verifyTokenInput.trim()}
                onClick={() => void handleSubmitEmailVerify()}
                className="px-4 py-2 rounded-xl bg-[#FC4C02] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Verify Email
              </button>
            </div>
          )}
          {verifyMessage && (
            <p
              className={`text-xs font-semibold ${
                verifyMessage.type === 'success'
                  ? 'text-[#16A36A]'
                  : verifyMessage.type === 'error'
                    ? 'text-red-600'
                    : 'text-[#242424]'
              }`}
            >
              {verifyMessage.text}
            </p>
          )}
        </div>

        {/* Change Password */}
        <form onSubmit={handleChangePassword} className="space-y-3 pt-2 border-t border-black/8">
          <p className="text-sm font-bold text-[#242424]">Change Password</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="password"
              required
              value={currentPw}
              onChange={(e) => setCurrentPw(e.target.value)}
              placeholder="Current password"
              className="px-3.5 py-2.5 rounded-xl border border-black/15 text-xs focus:outline-none focus:border-[#FC4C02]"
            />
            <input
              type="password"
              required
              minLength={6}
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              placeholder="New password (min 6 chars)"
              className="px-3.5 py-2.5 rounded-xl border border-black/15 text-xs focus:outline-none focus:border-[#FC4C02]"
            />
            <input
              type="password"
              required
              minLength={6}
              value={confirmPw}
              onChange={(e) => setConfirmPw(e.target.value)}
              placeholder="Confirm new password"
              className="px-3.5 py-2.5 rounded-xl border border-black/15 text-xs focus:outline-none focus:border-[#FC4C02]"
            />
          </div>
          {pwFeedback && (
            <p
              className={`text-xs font-semibold ${
                pwFeedback.type === 'success' ? 'text-[#16A36A]' : 'text-red-600'
              }`}
            >
              {pwFeedback.text}
            </p>
          )}
          <button
            type="submit"
            disabled={changingPw}
            className="px-4 py-2 rounded-xl bg-[#242424] hover:bg-black text-white text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            {changingPw ? 'Updating Password...' : 'Update Password'}
          </button>
        </form>

        {/* Active Sessions & Logout From All Devices */}
        <div className="space-y-3 pt-4 border-t border-black/8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-[#242424]">
                Active Sessions ({sessions.length})
              </p>
              <p className="text-xs text-[#686868]">
                Rotating JWT refresh sessions tracked securely on the backend.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={loadingSessions}
                onClick={() => void loadSessions()}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-black/5 hover:bg-black/10 text-xs font-bold cursor-pointer"
              >
                <RefreshCw size={12} className={loadingSessions ? 'animate-spin' : ''} /> Refresh
              </button>
              <button
                type="button"
                onClick={() => setShowRevokeAllConfirm(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 text-xs font-bold cursor-pointer"
              >
                <LogOut size={13} /> Logout From All Devices
              </button>
            </div>
          </div>

          {sessions.length === 0 ? (
            <p className="text-xs text-[#686868] bg-[#FFF8F4] p-3 rounded-xl">
              {loadingSessions ? 'Loading active sessions...' : 'No active refresh sessions found.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className="p-3 rounded-2xl bg-[#FFF8F4] border border-black/5 flex items-center justify-between text-xs"
                >
                  <div>
                    <p className="font-bold text-[#242424] font-mono-num">
                      Session · {s.sessionTag}
                    </p>
                    <p className="text-[11px] text-[#686868]">
                      Started{' '}
                      {new Date(s.createdAt).toLocaleString('en-IN', {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </p>
                  </div>
                  {s.isCurrent && (
                    <span className="px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#16A36A] text-[10px] font-bold">
                      Current Device
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}

          {showRevokeAllConfirm && (
            <div className="p-4 rounded-2xl bg-red-50 border border-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs font-semibold text-red-800">
                Sign out from all browsers and devices? You will need to sign in again.
              </p>
              <div className="flex gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowRevokeAllConfirm(false)}
                  className="px-3 py-1.5 rounded-xl bg-white text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={revokingAll}
                  onClick={async () => {
                    setRevokingAll(true);
                    await logoutAllDevices();
                    setRevokingAll(false);
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer"
                >
                  {revokingAll ? 'Signing Out...' : 'Confirm Logout All'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Account Deletion Request */}
        <div className="pt-4 border-t border-black/8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-[#242424]">Account Deletion Request</p>
            <p className="text-xs text-[#686868]">
              {currentUser.accountDeletionRequestedAt
                ? `Deletion request submitted on ${new Date(
                    currentUser.accountDeletionRequestedAt
                  ).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })} (Pending Admin Review).`
                : 'Request permanent account closure and data deletion under campus privacy controls.'}
            </p>
          </div>
          {!currentUser.accountDeletionRequestedAt && (
            <button
              type="button"
              onClick={() => setShowDeleteModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 text-xs font-bold cursor-pointer shrink-0"
            >
              <Trash2 size={13} /> Request Account Deletion
            </button>
          )}
        </div>
      </div>

      {/* 6. Backend Connection Status & Swiggy MCP Integration */}
      <div className="bg-white rounded-[24px] p-5 sm:p-6 border border-black/8 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold flex items-center gap-2">
            <Database size={18} className="text-[#FC4C02]" /> Backend &amp; Swiggy MCP Status
          </h2>
          <button
            type="button"
            disabled={refreshingHealth}
            onClick={() => void handleRefreshHealth()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FFF8F4] hover:bg-[#FFF0E8] text-xs font-bold text-[#242424] cursor-pointer"
          >
            <RefreshCw size={12} className={refreshingHealth ? 'animate-spin' : ''} /> Refresh Health
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 rounded-2xl bg-[#FFF8F4] space-y-1.5">
            <p className="font-bold text-[#686868] flex items-center gap-1">
              <Server size={13} /> Express API
            </p>
            <span
              className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                backendHealth?.ok
                  ? 'bg-[#ECFDF5] text-[#16A36A]'
                  : 'bg-red-50 text-red-600'
              }`}
            >
              {backendHealth?.ok ? 'Connected' : 'Unreachable'}
            </span>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#FFF8F4] space-y-1.5">
            <p className="font-bold text-[#686868]">MongoDB Atlas</p>
            <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${mongoStatus.tone}`}>
              {mongoStatus.label}
            </span>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#FFF8F4] space-y-1.5">
            <p className="font-bold text-[#686868]">Realtime (SSE)</p>
            <span
              className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                realtimeConnected
                  ? 'bg-[#ECFDF5] text-[#16A36A]'
                  : 'bg-amber-50 text-amber-700'
              }`}
            >
              {realtimeConnected
                ? `Connected (${backendHealth?.realtime?.activeClients ?? 1} active)`
                : 'Disconnected'}
            </span>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#FFF8F4] space-y-1.5">
            <p className="font-bold text-[#686868]">Redis Rate Limit</p>
            <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${redisStatus.tone}`}>
              {redisStatus.label}
            </span>
          </div>
        </div>

        {/* Official Swiggy MCP Status */}
        <div className="p-4 rounded-2xl bg-[#FFF8F4] border border-black/5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-bold text-[#242424]">Official Swiggy MCP (Food &amp; Dineout)</p>
              <p className="text-[11px] text-[#686868]">
                OAuth 2.1 PKCE verified status — never displays Connected unless authentication succeeds.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={verifyingMcp}
                onClick={() => void loadMcpStatus(true)}
                className="px-3 py-1.5 rounded-xl bg-white border border-black/15 text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {verifyingMcp ? 'Verifying Auth...' : 'Verify MCP Auth'}
              </button>
              <a
                href="https://mcp.swiggy.com/builders/docs/index.md"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[#FC4C02] font-bold hover:underline"
              >
                Docs <ExternalLink size={11} />
              </a>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3 rounded-xl bg-white border border-black/5 flex items-center justify-between gap-2">
              <span className="font-bold text-[#242424]">Swiggy Food MCP</span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  mcpStatus?.food.authenticated
                    ? 'bg-[#ECFDF5] text-[#16A36A]'
                    : 'bg-black/5 text-[#686868]'
                }`}
              >
                {mcpStatus?.food.authenticated
                  ? 'Connected'
                  : mcpStatus?.food.statusText || 'Not Authenticated'}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-white border border-black/5 flex items-center justify-between gap-2">
              <span className="font-bold text-[#242424]">Swiggy Dineout MCP</span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  mcpStatus?.dineout.authenticated
                    ? 'bg-[#ECFDF5] text-[#16A36A]'
                    : 'bg-black/5 text-[#686868]'
                }`}
              >
                {mcpStatus?.dineout.authenticated
                  ? 'Connected'
                  : mcpStatus?.dineout.statusText || 'Not Authenticated'}
              </span>
            </div>
          </div>
        </div>

        {/* Restricted Reset Demo Data (Authorized Platform Admin in Demo Mode ONLY) */}
        {canResetDemo && (
          <div className="pt-4 border-t border-black/8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-[#242424]">Platform Admin Demo Reset</p>
              <p className="text-xs text-[#686868]">
                Reset demo campus records to initial seeded state (available only in dev/demo mode).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowResetConfirm(true)}
              className="px-4 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 text-xs font-bold cursor-pointer shrink-0"
            >
              Reset Demo Data
            </button>
          </div>
        )}
      </div>

      {/* Confirmation Modal: Account Deletion Request */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitDeletionRequest}
            className="bg-white rounded-[26px] max-w-md w-full p-6 shadow-2xl border border-black/10 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h3 className="font-display text-lg font-extrabold text-[#242424]">
                  Confirm Account Deletion Request
                </h3>
                <p className="text-xs text-[#686868] mt-1">
                  This logs a deletion request for <strong>{currentUser.email}</strong>. Type{' '}
                  <code>DELETE</code> below to confirm.
                </p>
              </div>
            </div>
            <input
              type="text"
              required
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder='Type "DELETE"'
              className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm font-mono-num"
            />
            <textarea
              rows={2}
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              placeholder="Optional reason for leaving..."
              className="w-full px-3.5 py-2 rounded-xl border border-black/15 text-xs"
            />
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-black/5 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingDelete || deleteConfirmText.trim() !== 'DELETE'}
                className="flex-1 py-2.5 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {submittingDelete ? 'Submitting...' : 'Submit Deletion Request'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirmation Modal: Platform Admin Reset Demo Data */}
      {showResetConfirm && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-[26px] max-w-md w-full p-6 shadow-2xl border border-black/10 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h3 className="font-display text-lg font-extrabold text-[#242424]">
                  Reset Demo Ecosystem Data?
                </h3>
                <p className="text-xs text-[#686868] mt-1">
                  This restores seeded campus orders, cravings, and demo records. Only proceed if you want to wipe test changes.
                </p>
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="flex-1 py-2.5 rounded-xl bg-black/5 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resettingDemo}
                onClick={() => void handleConfirmResetDemo()}
                className="flex-1 py-2.5 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {resettingDemo ? 'Resetting...' : 'Confirm Reset'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const SupportPage: React.FC = () => {
  const { ecosystem, currentUser, createSupportTicket, resolveSupportTicket } = useApp();
  const [category, setCategory] = useState<SupportTicket['category']>('ORDER_ISSUE');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [orderId, setOrderId] = useState('');

  const myTickets = (ecosystem.supportTickets || []).filter(
    (t) =>
      t.userId === currentUser.id ||
      currentUser.role === 'CAMPUS_ADMIN' ||
      currentUser.role === 'PLATFORM_ADMIN'
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) return;
    createSupportTicket({ category, subject, message, orderId });
    setSubject('');
    setMessage('');
    setOrderId('');
  };

  return (
    <div className="max-w-[1040px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-[#FC4C02]">Campus Help Desk</p>
        <h1 className="font-display text-3xl font-extrabold text-[#242424] mt-1 flex items-center gap-2">
          <HelpCircle size={25} className="text-[#FC4C02]" /> Support &amp; Disclosures
        </h1>
        <p className="text-sm text-[#686868] mt-1">
          Get help with Campus Crave thresholds, simulated escrow refunds, or Student Pass verification.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form onSubmit={handleSubmit} className="lg:col-span-6 bg-white rounded-[24px] p-6 border border-black/8 shadow-sm space-y-4">
          <h2 className="font-display text-lg font-bold">Submit a Support Ticket</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#686868] mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SupportTicket['category'])}
                className="w-full px-3 py-2.5 rounded-xl border border-black/15 text-xs font-semibold bg-white"
              >
                <option value="ORDER_ISSUE">Order Issue</option>
                <option value="CAMPUS_CRAVE_REFUND">Campus Crave Refund</option>
                <option value="STUDENT_VERIFICATION">Student ID Verification</option>
                <option value="PARTNER_ONBOARDING">Partner Onboarding</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#686868] mb-1">Order ID (Optional)</label>
              <input
                type="text"
                value={orderId}
                onChange={(e) => setOrderId(e.target.value)}
                placeholder="e.g. ord-1004"
                className="w-full px-3 py-2.5 rounded-xl border border-black/15 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-[#686868] mb-1">Subject</label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Briefly describe your issue"
              className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#686868] mb-1">Details</label>
            <textarea
              rows={3}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Include pickup hub, drop name, or campus details..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm"
            />
          </div>
          <button type="submit" className="w-full py-3 rounded-xl bg-[#FC4C02] text-white text-xs font-bold cursor-pointer">
            Submit Ticket
          </button>
        </form>

        <div className="lg:col-span-6 space-y-4">
          <div className="bg-white rounded-[24px] p-6 border border-black/8 shadow-sm space-y-3">
            <h2 className="font-display text-lg font-bold flex items-center gap-2">
              <ShieldCheck size={18} className="text-[#16A36A]" /> Hackathon &amp; Simulation Disclosures
            </h2>
            <ul className="text-xs text-[#686868] space-y-2 leading-relaxed">
              <li>• <strong>Simulated Payments:</strong> UPI, Student Wallet, and Campus Crave escrow holds are simulated—no real financial transactions occur.</li>
              <li>• <strong>Student Verification:</strong> College ID verification can be tested directly via the Campus Admin Verification Queue.</li>
              <li>• <strong>Swiggy MCP:</strong> Live Swiggy Food &amp; Dineout MCP calls run only when authentic OAuth 2.1 tokens are configured on the server.</li>
            </ul>
          </div>

          <div className="bg-white rounded-[24px] p-6 border border-black/8 shadow-sm space-y-3">
            <h2 className="font-display text-lg font-bold">Recent Tickets ({myTickets.length})</h2>
            {myTickets.length === 0 ? (
              <p className="text-xs text-[#686868]">No open tickets.</p>
            ) : (
              myTickets.map((t) => (
                <div key={t.id} className="p-3.5 rounded-2xl bg-[#FFF8F4] flex items-start justify-between gap-3 text-xs">
                  <div>
                    <p className="font-bold text-[#242424]">{t.subject}</p>
                    <p className="text-[#686868] mt-0.5">{t.message}</p>
                    <p className="text-[11px] text-[#686868] mt-1">
                      #{t.id} · {t.category.replace(/_/g, ' ')} · {t.userName}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <span className={`font-bold ${t.status === 'RESOLVED' ? 'text-[#16A36A]' : 'text-[#FC4C02]'}`}>
                      {t.status}
                    </span>
                    {(currentUser.role === 'CAMPUS_ADMIN' || currentUser.role === 'PLATFORM_ADMIN') && (
                      <button
                        onClick={() => resolveSupportTicket(t.id)}
                        className="text-[11px] font-bold underline cursor-pointer"
                      >
                        {t.status === 'OPEN' ? 'Mark Resolved' : 'Reopen'}
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const RestaurantOnboardingPage: React.FC = () => {
  const { ecosystem, selectedCampusId, registerRestaurantPartner, navigate } = useApp();
  const [name, setName] = useState('');
  const [campusId, setCampusId] = useState(selectedCampusId);
  const [servedCampusIds, setServedCampusIds] = useState<string[]>([selectedCampusId]);
  const [campusDropdownOpen, setCampusDropdownOpen] = useState(true);
  const [cuisines, setCuisines] = useState('South Indian, Biryani, Combos');

  const toggleServedCampus = (id: string) => {
    setServedCampusIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      }
      return [...prev, id];
    });
  };
  const [pickupEstimate, setPickupEstimate] = useState('10 mins pickup');
  const [priceForTwo, setPriceForTwo] = useState(160);
  const [isPureVeg, setIsPureVeg] = useState(false);
  const [tagline, setTagline] = useState('');
  const [studentOfferBadge, setStudentOfferBadge] = useState('15% OFF for Student Pass');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    registerRestaurantPartner({
      name,
      campusId,
      servedCampusIds,
      cuisines: cuisines.split(',').map((s) => s.trim()).filter(Boolean),
      isPureVeg,
      pickupEstimate,
      priceForTwo,
      tagline,
      studentOfferBadge,
    });
    navigate('/restaurant/dashboard');
  };

  return (
    <div className="max-w-[720px] mx-auto px-4 sm:px-6 py-10">
      <div className="bg-white rounded-[26px] p-7 sm:p-9 border border-black/8 shadow-sm">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#FC4C02]">
          <Store size={15} /> Restaurant Partner Onboarding
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#242424] mt-1">
          Register Your Campus Kitchen
        </h1>
        <p className="text-sm text-[#686868] mt-1.5">
          Launch student menus, view live campus cravings, and publish minimum-order Food Drops. New kitchens appear in Platform Admin&apos;s approval queue.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#242424] mb-1">Kitchen / Canteen Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Chettinad Hostel Express"
              className="w-full px-4 py-2.5 rounded-xl border border-black/15 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#242424] mb-1">Primary Campus</label>
              <select
                value={campusId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setCampusId(nextId);
                  setServedCampusIds((prev) => (prev.includes(nextId) ? prev : [nextId, ...prev]));
                }}
                className="w-full px-4 py-2.5 rounded-xl border border-black/15 text-sm bg-white"
              >
                {ecosystem.campuses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.collegeName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#242424] mb-1">Cuisines (comma separated)</label>
              <input
                type="text"
                value={cuisines}
                onChange={(e) => setCuisines(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-black/15 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-[#242424] mb-1">
              Add Campuses for Delivery (Checkboxes)
            </label>
            <div className="rounded-xl border border-black/15 bg-white overflow-hidden">
              <button
                type="button"
                onClick={() => setCampusDropdownOpen((v) => !v)}
                aria-expanded={campusDropdownOpen}
                className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-semibold text-[#242424] cursor-pointer hover:bg-[#FFF8F4]"
              >
                <span>
                  {servedCampusIds.length} campus{servedCampusIds.length > 1 ? 'es' : ''} selected (
                  {ecosystem.campuses
                    .filter((c) => servedCampusIds.includes(c.id))
                    .map((c) => c.collegeName)
                    .join(', ')}
                  )
                </span>
                <span>{campusDropdownOpen ? '▲' : '▼'}</span>
              </button>
              {campusDropdownOpen && (
                <div className="border-t border-black/10 px-4 py-2.5 grid grid-cols-1 sm:grid-cols-3 gap-2 bg-[#FFF8F4]/60">
                  {ecosystem.campuses.map((c) => (
                    <label key={c.id} className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={servedCampusIds.includes(c.id)}
                        onChange={() => toggleServedCampus(c.id)}
                        className="accent-[#FC4C02] w-4 h-4"
                      />
                      <span>{c.collegeName}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#242424] mb-1">Pickup Time</label>
              <input
                type="text"
                value={pickupEstimate}
                onChange={(e) => setPickupEstimate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#242424] mb-1">Price for Two (₹)</label>
              <input
                type="number"
                min={60}
                value={priceForTwo}
                onChange={(e) => setPriceForTwo(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm tabular-nums"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPureVeg}
                  onChange={(e) => setIsPureVeg(e.target.checked)}
                  className="accent-[#16A36A] w-4 h-4"
                />
                Pure Veg Kitchen
              </label>
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-[#242424] mb-1">Student Launch Offer Badge</label>
            <input
              type="text"
              value={studentOfferBadge}
              onChange={(e) => setStudentOfferBadge(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-black/15 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#242424] mb-1">Tagline</label>
            <input
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="Fast hostel portions under ₹99..."
              className="w-full px-4 py-2.5 rounded-xl border border-black/15 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full py-3.5 rounded-xl bg-[#FC4C02] hover:bg-[#E9440A] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Sparkles size={15} /> Submit &amp; Open Partner Portal
          </button>
        </form>
      </div>
    </div>
  );
};
