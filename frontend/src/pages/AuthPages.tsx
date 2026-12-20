import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Database,
  Flame,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
  Store,
  TicketPercent,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { DishVisual } from '../components/DishVisual.tsx';
import { useApp } from '../context/AppContext.tsx';
import { apiClient } from '../lib/api.ts';
import type { DietaryPreference, UserRole } from '../types/swiggy.ts';

export const LoginPage: React.FC<{
  isSignup?: boolean;
  defaultRole?: 'STUDENT' | 'RESTAURANT_PARTNER';
  initialMode?: 'signin' | 'signup' | 'forgot' | 'reset';
  notice?: string;
}> = ({ isSignup = false, defaultRole = 'STUDENT', initialMode, notice }) => {
  const {
    ecosystem,
    demoAccounts,
    currentUser,
    signInWithEmail,
    signUpWithEmail,
    sendPhoneOtp,
    verifyPhoneOtp,
    sendPasswordReset,
    updatePassword,
    resendVerificationEmail,
    setPendingRedirectPath,
    isAuthenticated,
    isDemoModeEnabled,
    backendMode,
    selectedCampusId,
    navigate,
  } = useApp();

  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot' | 'reset'>(
    initialMode || (isSignup ? 'signup' : 'signin')
  );
  const [authMethod, setAuthMethod] = useState<'email' | 'phone'>('email');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<'STUDENT' | 'RESTAURANT_PARTNER'>(defaultRole);
  const [campusId, setCampusId] = useState(selectedCampusId);
  const [collegeIdNumber, setCollegeIdNumber] = useState('');
  const [restaurantDetailsOpen, setRestaurantDetailsOpen] = useState(defaultRole === 'RESTAURANT_PARTNER');
  const [restaurantName, setRestaurantName] = useState('');
  const [restaurantCuisines, setRestaurantCuisines] = useState('South Indian, Biryani, Meals');
  const [restaurantIsPureVeg, setRestaurantIsPureVeg] = useState(false);
  const [restaurantPriceForTwo, setRestaurantPriceForTwo] = useState(180);
  const [restaurantTagline, setRestaurantTagline] = useState('');
  const [restaurantHours, setRestaurantHours] = useState('9:00 AM – 11:00 PM');
  const [servedCampusIds, setServedCampusIds] = useState<string[]>([selectedCampusId]);
  const [campusDropdownOpen, setCampusDropdownOpen] = useState(true);
  const [phone, setPhone] = useState('');

  useEffect(() => {
    if (role === 'RESTAURANT_PARTNER') {
      setRestaurantDetailsOpen(true);
      setCampusDropdownOpen(true);
    }
  }, [role]);

  useEffect(() => {
    setServedCampusIds((prev) => (prev.includes(campusId) ? prev : [campusId, ...prev]));
  }, [campusId]);

  const toggleServedCampus = (id: string) => {
    setServedCampusIds((prev) => {
      if (prev.includes(id)) {
        // Keep at least one delivery campus checked
        return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      }
      return [...prev, id];
    });
  };
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [demoOtpHint, setDemoOtpHint] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittingDemoId, setSubmittingDemoId] = useState<string | null>(null);
  const [verificationSentTo, setVerificationSentTo] = useState('');

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPendingRedirectPath(null);
        navigate('/');
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [navigate, setPendingRedirectPath]);

  const handleCloseDrawer = () => {
    setPendingRedirectPath(null);
    navigate('/');
  };

  const handleUseDemoAccount = async (account: (typeof demoAccounts)[number]) => {
    if (submitting || submittingDemoId) return;
    setFormError(null);
    setMode('signin');
    setAuthMethod('email');
    setSubmittingDemoId(account.id);
    try {
      let demoPass = account.demoPassword;
      if (!demoPass) {
        const fresh = await apiClient.getDemoUsers();
        demoPass = fresh.data?.users?.find((u) => u.id === account.id)?.demoPassword;
      }
      demoPass = demoPass || 'demo123';
      setEmail(account.email);
      setPassword(demoPass);
      const res = await signInWithEmail(account.email, demoPass);
      if (!res.ok) {
        setFormError(
          res.error ||
            `Demo login failed for ${account.email}. Verify your MongoDB users are seeded or check your password.`
        );
      }
    } finally {
      setSubmittingDemoId(null);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      if (mode === 'signin') {
        if (!email.trim() || password.length < 6) {
          setFormError('Enter your email and a valid password (min 6 characters).');
          return;
        }
        const res = await signInWithEmail(email, password);
        if (!res.ok) {
          setFormError(res.error || 'Invalid email or password. Please check your credentials.');
        }
      } else if (mode === 'forgot') {
        const ok = await sendPasswordReset(email);
        if (!ok) setFormError('Please enter a valid registered email address.');
      } else if (mode === 'reset') {
        if (password.length < 6) {
          setFormError('New password must be at least 6 characters.');
          return;
        }
        if (password !== confirmPassword) {
          setFormError('Passwords do not match.');
          return;
        }
        await updatePassword(password);
      } else {
        if (name.trim().length < 2) {
          setFormError('Please enter your full name (at least 2 characters).');
          return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
          setFormError('Please enter a valid email address.');
          return;
        }
        if (password.length < 6) {
          setFormError('Password must be at least 6 characters.');
          return;
        }
        const res = await signUpWithEmail({
          name,
          email,
          password,
          role,
          campusId: role === 'RESTAURANT_PARTNER' ? servedCampusIds[0] || campusId : campusId,
          collegeIdNumber,
          restaurantDetails:
            role === 'RESTAURANT_PARTNER' && restaurantName.trim().length >= 2
              ? {
                  restaurantName: restaurantName.trim(),
                  cuisines: restaurantCuisines.trim(),
                  isPureVeg: restaurantIsPureVeg,
                  priceForTwo: restaurantPriceForTwo,
                  tagline: restaurantTagline.trim(),
                  operatingHours: restaurantHours.trim(),
                  servedCampusIds,
                }
              : undefined,
        });
        if (res.ok && email) {
          setVerificationSentTo(email.trim().toLowerCase());
        } else if (!res.ok) {
          setFormError(res.error || 'Could not create account. Review your details or sign in instead.');
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      const res = await sendPhoneOtp(phone);
      if (!res.ok) {
        setFormError(res.error || 'Unable to send verification OTP.');
        return;
      }
      setOtpSent(true);
      setDemoOtpHint(res.demoOtpHint || null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      const ok = await verifyPhoneOtp({
        phone,
        otp,
        name: name || undefined,
        campusId,
        role,
      });
      if (!ok) {
        setFormError('OTP verification failed. Please double-check the 6-digit code.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const headingText =
    mode === 'signup'
      ? role === 'RESTAURANT_PARTNER'
        ? 'Partner Sign up'
        : 'Sign up'
      : mode === 'forgot'
        ? 'Forgot password'
        : mode === 'reset'
          ? 'Reset password'
          : 'Login';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex justify-end animate-fadeIn"
      onClick={handleCloseDrawer}
      role="dialog"
      aria-modal="true"
      aria-label="Swiggy Student Authentication Drawer"
    >
      {/* Clean White Right Slide-Over Panel */}
      <div
        className="w-full max-w-[460px] h-full bg-white shadow-2xl overflow-y-auto px-6 py-6 sm:px-8 sm:py-8 flex flex-col justify-between gap-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="space-y-5">
          {/* Top Bar: Close + Backend Badge */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleCloseDrawer}
              aria-label="Close authentication panel"
              className="p-2 -ml-2 rounded-xl text-[#242424] hover:bg-black/5 transition-colors cursor-pointer"
            >
              <X size={22} />
            </button>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#FFF8F4] text-[#242424] border border-black/8">
              <Database size={11} className="text-[#FC4C02]" />
              {backendMode === 'MONGODB_LIVE' ? 'MongoDB + JWT Auth' : 'Local Persistent Demo'}
            </span>
          </div>

          {/* Swiggy-Style Drawer Header */}
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="font-display text-3xl font-extrabold text-[#242424] tracking-tight">
                {headingText}
              </h1>
              <p className="text-xs sm:text-sm text-[#686868] mt-1">
                {mode === 'signin' ? (
                  <>
                    or{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setFormError(null);
                        setMode('signup');
                      }}
                      className="font-bold text-[#FC4C02] hover:underline cursor-pointer"
                    >
                      create an account
                    </button>
                  </>
                ) : (
                  <>
                    or{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setFormError(null);
                        setMode('signin');
                      }}
                      className="font-bold text-[#FC4C02] hover:underline cursor-pointer"
                    >
                      login to your account
                    </button>
                  </>
                )}
              </p>
              <div className="w-8 h-[2px] bg-[#242424] mt-3.5" />
            </div>
            <div className="w-14 h-14 rounded-2xl bg-[#FFF0E8] text-[#FC4C02] flex items-center justify-center shrink-0 border border-[#FC4C02]/15">
              <Flame size={26} />
            </div>
          </div>

          {notice && (
            <div className="p-3 rounded-xl bg-[#FFF8F4] border border-[#FC4C02]/25 text-xs font-semibold text-[#242424]">
              {notice}
            </div>
          )}

          {formError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700 flex items-start gap-2"
            >
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          {/* Mode Pills */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#FFF8F4] border border-black/8">
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setMode('signin');
              }}
              className={`py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${mode === 'signin' ? 'bg-white text-[#FC4C02] shadow-xs' : 'text-[#686868]'
                }`}
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setMode('signup');
              }}
              className={`py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${mode === 'signup' ? 'bg-white text-[#FC4C02] shadow-xs' : 'text-[#686868]'
                }`}
            >
              Create Account
            </button>
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setAuthMethod('email');
                setMode('forgot');
              }}
              className={`py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${mode === 'forgot' || mode === 'reset' ? 'bg-white text-[#FC4C02] shadow-xs' : 'text-[#686868]'
                }`}
            >
              Recovery
            </button>
          </div>

          {/* Auth Provider Tabs (Email vs Phone OTP) when signing in or signing up */}
          {(mode === 'signin' || mode === 'signup') && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setAuthMethod('email');
                  setFormError(null);
                }}
                className={`py-2 px-3 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${authMethod === 'email'
                  ? 'bg-[#FFF0E8] border-[#FC4C02] text-[#FC4C02]'
                  : 'bg-white border-black/10 text-[#686868]'
                  }`}
              >
                <Mail size={14} /> Email &amp; Password
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMethod('phone');
                  setFormError(null);
                }}
                className={`py-2 px-3 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${authMethod === 'phone'
                  ? 'bg-[#FFF0E8] border-[#FC4C02] text-[#FC4C02]'
                  : 'bg-white border-black/10 text-[#686868]'
                  }`}
              >
                <Phone size={14} /> Phone OTP
              </button>
            </div>
          )}

          {/* PHONE OTP FLOW */}
          {(mode === 'signin' || mode === 'signup') && authMethod === 'phone' ? (
            <form onSubmit={otpSent ? handleVerifyOtp : handleSendOtp} className="space-y-3.5">
              {mode === 'signup' && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-[#242424] mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Rohan Verma"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm focus:outline-none focus:border-[#FC4C02]"
                    />
                  </div>
                  <div className={role === 'STUDENT' ? 'grid grid-cols-2 gap-3' : ''}>
                    <div>
                      <label className="block text-xs font-bold text-[#242424] mb-1">Account Type</label>
                      <select
                        value={role}
                        onChange={(e) => setRole(e.target.value as 'STUDENT' | 'RESTAURANT_PARTNER')}
                        className="w-full px-3 py-2.5 rounded-xl border border-black/15 text-xs font-semibold bg-white focus:outline-none"
                      >
                        <option value="STUDENT">Student</option>
                        <option value="RESTAURANT_PARTNER">Restaurant Partner</option>
                      </select>
                    </div>
                    {role === 'STUDENT' && (
                      <div>
                        <label className="block text-xs font-bold text-[#242424] mb-1">Campus</label>
                        <select
                          value={campusId}
                          onChange={(e) => setCampusId(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl border border-black/15 text-xs font-semibold bg-white focus:outline-none"
                        >
                          {ecosystem.campuses.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.collegeName}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-bold text-[#242424] mb-1">
                  Phone Number (+91 India)
                </label>
                <div className="relative">
                  <Phone size={15} className="absolute left-3.5 top-3 text-[#686868]" />
                  <input
                    type="tel"
                    required
                    disabled={otpSent}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. 9876543210"
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-black/15 text-sm tabular-nums focus:outline-none focus:border-[#FC4C02] disabled:bg-black/5"
                  />
                </div>
              </div>

              {otpSent && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-[#242424]">Enter 6-Digit OTP</label>
                    <button
                      type="button"
                      onClick={() => {
                        setOtpSent(false);
                        setOtp('');
                      }}
                      className="text-[11px] font-bold text-[#FC4C02] hover:underline cursor-pointer"
                    >
                      Change number
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    placeholder="Enter 6-digit code"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm font-mono-num tracking-widest focus:outline-none focus:border-[#FC4C02]"
                  />
                  {demoOtpHint && (
                    <p className="text-[11px] font-semibold text-[#16A36A] mt-1">
                      Local Demo Mode OTP: <strong>{demoOtpHint}</strong>
                    </p>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-[#FC4C02] hover:bg-[#E9440A] text-white text-sm font-bold uppercase tracking-wide transition-colors cursor-pointer disabled:opacity-60"
              >
                {submitting
                  ? 'Please wait...'
                  : otpSent
                    ? 'Verify OTP & Continue'
                    : 'Send OTP'}
              </button>
            </form>
          ) : (
            /* EMAIL & PASSWORD / RECOVERY FORM */
            <form onSubmit={handleEmailSubmit} className="space-y-3.5">
              {mode === 'signup' && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-[#242424] mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Rohan Verma"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm focus:outline-none focus:border-[#FC4C02]"
                    />
                  </div>
                  <div className={role === 'STUDENT' ? 'grid grid-cols-2 gap-3' : ''}>
                    <div>
                      <label className="block text-xs font-bold text-[#242424] mb-1">Account Type</label>
                      <select
                        value={role}
                        onChange={(e) => setRole(e.target.value as 'STUDENT' | 'RESTAURANT_PARTNER')}
                        className="w-full px-3 py-2.5 rounded-xl border border-black/15 text-xs font-semibold bg-white focus:outline-none"
                      >
                        <option value="STUDENT">Student</option>
                        <option value="RESTAURANT_PARTNER">Restaurant Partner</option>
                      </select>
                    </div>
                    {role === 'STUDENT' && (
                      <div>
                        <label className="block text-xs font-bold text-[#242424] mb-1">Campus</label>
                        <select
                          value={campusId}
                          onChange={(e) => setCampusId(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl border border-black/15 text-xs font-semibold bg-white focus:outline-none"
                        >
                          {ecosystem.campuses.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.collegeName}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                  {role === 'STUDENT' ? (
                    <div>
                      <label className="block text-xs font-bold text-[#242424] mb-1">
                        College Roll / ID (Simulated Verification)
                      </label>
                      <input
                        type="text"
                        value={collegeIdNumber}
                        onChange={(e) => setCollegeIdNumber(e.target.value)}
                        placeholder="e.g. CS23B042"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm focus:outline-none focus:border-[#FC4C02]"
                      />
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-[#FC4C02]/25 bg-[#FFF8F4] overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setRestaurantDetailsOpen((v) => !v)}
                        aria-expanded={restaurantDetailsOpen}
                        className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-bold text-[#242424] cursor-pointer hover:bg-[#FFF0E8]/70 transition-colors"
                      >
                        <span className="inline-flex items-center gap-1.5 text-[#FC4C02]">
                          <Store size={14} /> Restaurant Details
                        </span>
                        {restaurantDetailsOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                      </button>

                      {restaurantDetailsOpen && (
                        <div className="px-3.5 pb-3.5 pt-2 border-t border-[#FC4C02]/15 space-y-2.5">
                          <div>
                            <label className="block text-[11px] font-bold text-[#242424] mb-1">
                              Restaurant / Kitchen Name
                            </label>
                            <input
                              type="text"
                              value={restaurantName}
                              onChange={(e) => setRestaurantName(e.target.value)}
                              placeholder="e.g. Chettinad Hostel Express"
                              className="w-full px-3 py-2 rounded-xl border border-black/15 bg-white text-xs focus:outline-none focus:border-[#FC4C02]"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-[#242424] mb-1">
                              Cuisines (comma-separated)
                            </label>
                            <input
                              type="text"
                              value={restaurantCuisines}
                              onChange={(e) => setRestaurantCuisines(e.target.value)}
                              placeholder="e.g. Biryani, South Indian, Snacks"
                              className="w-full px-3 py-2 rounded-xl border border-black/15 bg-white text-xs focus:outline-none focus:border-[#FC4C02]"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-[11px] font-bold text-[#242424] mb-1">
                                Dietary Type
                              </label>
                              <select
                                value={restaurantIsPureVeg ? 'VEG' : 'ALL'}
                                onChange={(e) => setRestaurantIsPureVeg(e.target.value === 'VEG')}
                                className="w-full px-2.5 py-2 rounded-xl border border-black/15 bg-white text-xs font-semibold focus:outline-none focus:border-[#FC4C02]"
                              >
                                <option value="ALL">Veg &amp; Non-Veg</option>
                                <option value="VEG">Pure Veg</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-[#242424] mb-1">
                                Price for Two (₹)
                              </label>
                              <input
                                type="number"
                                min={40}
                                max={5000}
                                value={restaurantPriceForTwo}
                                onChange={(e) => setRestaurantPriceForTwo(Number(e.target.value) || 180)}
                                className="w-full px-2.5 py-2 rounded-xl border border-black/15 bg-white text-xs tabular-nums focus:outline-none focus:border-[#FC4C02]"
                              />
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-[11px] font-bold text-[#242424] mb-1">
                                Tagline / Landmark
                              </label>
                              <input
                                type="text"
                                value={restaurantTagline}
                                onChange={(e) => setRestaurantTagline(e.target.value)}
                                placeholder="Near Gajendra Gate"
                                className="w-full px-2.5 py-2 rounded-xl border border-black/15 bg-white text-xs focus:outline-none focus:border-[#FC4C02]"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-[#242424] mb-1">
                                Operating Hours
                              </label>
                              <input
                                type="text"
                                value={restaurantHours}
                                onChange={(e) => setRestaurantHours(e.target.value)}
                                placeholder="9 AM – 11 PM"
                                className="w-full px-2.5 py-2 rounded-xl border border-black/15 bg-white text-xs focus:outline-none focus:border-[#FC4C02]"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-[#242424] mb-1">
                              Deliver to Campuses (Select Campuses)
                            </label>
                            <div className="rounded-xl border border-black/15 bg-white overflow-hidden">
                              <button
                                type="button"
                                onClick={() => setCampusDropdownOpen((v) => !v)}
                                aria-expanded={campusDropdownOpen}
                                className="w-full px-3 py-2 flex items-center justify-between text-xs font-semibold text-[#242424] cursor-pointer hover:bg-[#FFF8F4]"
                              >
                                <span className="truncate">
                                  {servedCampusIds.length === 0
                                    ? 'Choose delivery campuses'
                                    : `${servedCampusIds.length} campus${servedCampusIds.length > 1 ? 'es' : ''} selected (${ecosystem.campuses
                                        .filter((c) => servedCampusIds.includes(c.id))
                                        .map((c) => c.collegeName)
                                        .join(', ')})`}
                                </span>
                                {campusDropdownOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                              </button>
                              {campusDropdownOpen && (
                                <div className="border-t border-black/10 px-3 py-2 space-y-1.5 max-h-36 overflow-y-auto bg-[#FFF8F4]/50">
                                  {ecosystem.campuses.map((c) => {
                                    const checked = servedCampusIds.includes(c.id);
                                    return (
                                      <label
                                        key={c.id}
                                        className="flex items-center justify-between gap-2 text-xs font-medium text-[#242424] cursor-pointer py-0.5"
                                      >
                                        <span className="inline-flex items-center gap-2">
                                          <input
                                            type="checkbox"
                                            checked={checked}
                                            onChange={() => toggleServedCampus(c.id)}
                                            className="accent-[#FC4C02] w-4 h-4 rounded cursor-pointer"
                                          />
                                          <span>{c.collegeName}</span>
                                        </span>
                                        <span className="text-[10px] text-[#686868]">{c.city}</span>
                                      </label>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </div>
                          <p className="text-[10px] text-[#686868]">
                            Fill Restaurant Name to create your kitchen now, or leave blank to set it up in Partner Onboarding.
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}

              {mode !== 'reset' && (
                <div>
                  <label className="block text-xs font-bold text-[#242424] mb-1">Email Address</label>
                  <div className="relative">
                    <Mail size={15} className="absolute left-3.5 top-3 text-[#686868]" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="aarav.sharma@smail.iitm.ac.in"
                      className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-black/15 text-sm focus:outline-none focus:border-[#FC4C02]"
                    />
                  </div>
                </div>
              )}

              {mode !== 'forgot' && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-[#242424]">
                      {mode === 'reset' ? 'New Password' : 'Password'}
                    </label>
                    {mode === 'signin' && (
                      <button
                        type="button"
                        onClick={() => {
                          setFormError(null);
                          setMode('forgot');
                        }}
                        className="text-[11px] font-bold text-[#FC4C02] hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock size={15} className="absolute left-3.5 top-3 text-[#686868]" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min 6 characters"
                      className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-black/15 text-sm focus:outline-none focus:border-[#FC4C02]"
                    />
                  </div>
                </div>
              )}

              {mode === 'reset' && (
                <div>
                  <label className="block text-xs font-bold text-[#242424] mb-1">Confirm New Password</label>
                  <div className="relative">
                    <Lock size={15} className="absolute left-3.5 top-3 text-[#686868]" />
                    <input
                      type="password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-black/15 text-sm focus:outline-none focus:border-[#FC4C02]"
                    />
                  </div>
                  {confirmPassword && confirmPassword !== password && (
                    <p className="text-[11px] font-semibold text-red-600 mt-1">Passwords must match.</p>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || (mode === 'reset' && password !== confirmPassword)}
                className="w-full py-3 rounded-xl bg-[#FC4C02] hover:bg-[#E9440A] text-white text-sm font-bold uppercase tracking-wide transition-colors cursor-pointer disabled:opacity-60"
              >
                {submitting
                  ? 'Please wait...'
                  : mode === 'signup'
                    ? 'Create Campus Account'
                    : mode === 'forgot'
                      ? 'Send Recovery Link'
                      : mode === 'reset'
                        ? 'Save New Password'
                        : 'Sign In'}
              </button>

              {(verificationSentTo || email.includes('@')) && mode !== 'reset' && (
                <div className="flex items-center justify-between text-[11px] pt-0.5">
                  <span className="text-[#686868]">Need email verification?</span>
                  <button
                    type="button"
                    onClick={() => void resendVerificationEmail(verificationSentTo || email)}
                    className="font-bold text-[#FC4C02] hover:underline cursor-pointer"
                  >
                    Resend verification email
                  </button>
                </div>
              )}
            </form>
          )}

          {/* Dedicated Role Registration Links */}
          <div className="flex items-center justify-between text-[11px] pt-2 border-t border-black/8">
            <button
              type="button"
              onClick={() => {
                setRole('STUDENT');
                setMode('signup');
                navigate('/register/student');
              }}
              className="font-bold text-[#242424] hover:text-[#FC4C02] cursor-pointer"
            >
              Student Registration
            </button>
            <button
              type="button"
              onClick={() => {
                setRole('RESTAURANT_PARTNER');
                setMode('signup');
                navigate('/register/partner');
              }}
              className="font-bold text-[#242424] hover:text-[#FC4C02] cursor-pointer"
            >
              Restaurant Partner Signup
            </button>
          </div>

          {/* Controlled Hackathon Demo Accounts (real backend JWT + MongoDB auth) */}
          {isDemoModeEnabled && demoAccounts.length > 0 && (
            <div className="pt-4 border-t border-black/10 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#FC4C02]">
                    Demo Accounts — Try the App
                  </p>
                  <p className="text-[11px] text-[#686868] mt-0.5">
                    Autofills credentials and authenticates via backend JWT
                    {backendMode === 'MONGODB_LIVE' ? ' & MongoDB' : ' (Local Demo Store)'}.
                  </p>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-[#FFF0E8] text-[#FC4C02] text-[10px] font-bold shrink-0">
                  Demo Mode
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {demoAccounts.map((u) => {
                  const active = isAuthenticated && currentUser.id === u.id;
                  const busy = submittingDemoId === u.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      disabled={Boolean(submittingDemoId) || submitting}
                      onClick={() => void handleUseDemoAccount(u)}
                      className={`text-left p-3 rounded-xl border transition-all cursor-pointer disabled:opacity-60 ${
                        active
                          ? 'bg-[#FFF0E8] border-[#FC4C02] ring-1 ring-[#FC4C02]/30'
                          : 'bg-[#FFF8F4] border-black/10 hover:border-[#FC4C02]/50 hover:bg-white hover:shadow-xs'
                      }`}
                    >
                      <p className="font-bold text-xs text-[#242424] truncate">{u.name}</p>
                      <p className="text-[10px] font-bold text-[#FC4C02] uppercase mt-0.5 truncate">
                        {u.role.replace(/_/g, ' ')}
                      </p>
                      <p className="text-[10px] font-mono-num text-[#686868] truncate mt-1">
                        {u.email}
                      </p>
                      <span className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#242424] text-white text-[10px] font-bold">
                        {busy ? 'Signing in...' : 'Use Demo Account →'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <p className="text-[11px] text-[#686868] leading-relaxed border-t border-black/8 pt-3">
          By logging in, you acknowledge that Student ID verification and UPI/Wallet payments are simulated for Swiggy Food for Thought 2.0. Admin roles are provisioned exclusively by authorized platform operators.
        </p>
      </div>
    </div>
  );
};

export const OnboardingPage: React.FC = () => {
  const { ecosystem, currentUser, updateCurrentUserProfile, navigate } = useApp();
  const [name, setName] = useState(currentUser.name);
  const [campusId, setCampusId] = useState(currentUser.campusId);
  const [hostelBlock, setHostelBlock] = useState(currentUser.hostelBlock || 'Cauvery Hostel');
  const [dietary, setDietary] = useState<DietaryPreference>(currentUser.dietaryPreference);
  const [weeklyBudget, setWeeklyBudget] = useState(currentUser.weeklyBudget || 700);
  const [collegeIdNumber, setCollegeIdNumber] = useState(currentUser.collegeIdNumber || '');

  useEffect(() => {
    setName(currentUser.name);
    setCampusId(currentUser.campusId);
    setHostelBlock(currentUser.hostelBlock || 'Cauvery Hostel');
    setDietary(currentUser.dietaryPreference);
    setWeeklyBudget(currentUser.weeklyBudget || 700);
    setCollegeIdNumber(currentUser.collegeIdNumber || '');
  }, [
    currentUser.id,
    currentUser.name,
    currentUser.campusId,
    currentUser.hostelBlock,
    currentUser.dietaryPreference,
    currentUser.weeklyBudget,
    currentUser.collegeIdNumber,
  ]);

  const selectedCampus = ecosystem.campuses.find((c) => c.id === campusId) || ecosystem.campuses[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateCurrentUserProfile({
      name: name.trim() || currentUser.name,
      campusId,
      hostelBlock,
      dietaryPreference: dietary,
      weeklyBudget: Number(weeklyBudget),
      monthlyBudget: Number(weeklyBudget) * 4,
      collegeIdNumber: collegeIdNumber.trim() || undefined,
      verificationStatus: 'SIMULATED_VERIFIED',
      onboardingComplete: true,
    });
    navigate('/home');
  };

  return (
    <div className="max-w-[680px] mx-auto px-4 sm:px-6 py-10">
      <div className="bg-white rounded-[26px] p-7 sm:p-9 border border-black/8 shadow-sm">
        <p className="text-xs font-bold uppercase tracking-wider text-[#FC4C02]">
          Student Onboarding &amp; Preferences
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#242424] mt-1">
          Personalize your campus food experience
        </h1>
        <p className="text-sm text-[#686868] mt-1.5">
          Set your college campus, dietary preference, and weekly budget so recommendations and Campus Crave pools match your campus.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#242424] mb-1.5">Full Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full px-4 py-3 rounded-xl border border-black/15 text-sm focus:outline-none focus:border-[#FC4C02]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#242424] mb-1.5">College Roll / ID (Demo)</label>
              <input
                type="text"
                value={collegeIdNumber}
                onChange={(e) => setCollegeIdNumber(e.target.value)}
                placeholder="e.g. ME22B104"
                className="w-full px-4 py-3 rounded-xl border border-black/15 text-sm focus:outline-none focus:border-[#FC4C02]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#242424] mb-1.5">College &amp; Campus</label>
              <select
                value={campusId}
                onChange={(e) => {
                  setCampusId(e.target.value);
                  const next = ecosystem.campuses.find((c) => c.id === e.target.value);
                  if (next?.hostels[0]) setHostelBlock(next.hostels[0]);
                }}
                className="w-full px-4 py-3 rounded-xl border border-black/15 text-sm bg-white focus:outline-none focus:border-[#FC4C02]"
              >
                {ecosystem.campuses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.collegeName} ({c.city})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#242424] mb-1.5">Hostel / Pickup Zone</label>
              <select
                value={hostelBlock}
                onChange={(e) => setHostelBlock(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-black/15 text-sm bg-white focus:outline-none focus:border-[#FC4C02]"
              >
                {selectedCampus.hostels.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#242424] mb-1.5">Dietary Preference</label>
            <div className="grid grid-cols-3 gap-2.5">
              {(['ALL', 'VEG', 'NON_VEG'] as const).map((pref) => (
                <button
                  type="button"
                  key={pref}
                  onClick={() => setDietary(pref)}
                  className={`py-2.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${dietary === pref
                    ? 'bg-[#FC4C02] text-white border-[#FC4C02]'
                    : 'bg-[#FFF8F4] text-[#242424] border-black/8'
                    }`}
                >
                  {pref === 'ALL' ? 'Everything' : pref === 'VEG' ? 'Pure Veg' : 'Non-Veg Friendly'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#242424] mb-1.5">
              Weekly Food Budget Target (₹{weeklyBudget})
            </label>
            <input
              type="range"
              min={300}
              max={2000}
              step={50}
              value={weeklyBudget}
              onChange={(e) => setWeeklyBudget(Number(e.target.value))}
              className="w-full accent-[#FC4C02]"
            />
            <div className="flex justify-between text-xs text-[#686868] tabular-nums mt-1">
              <span>₹300 / wk</span>
              <span>Monthly equiv: ₹{weeklyBudget * 4}</span>
              <span>₹2,000 / wk</span>
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-3.5 rounded-xl bg-[#FC4C02] hover:bg-[#E9440A] text-white font-bold text-sm transition-colors cursor-pointer"
          >
            Save &amp; Open Student Dashboard
          </button>
        </form>
      </div>
    </div>
  );
};

export const StudentDashboardPage: React.FC = () => {
  const {
    currentUser,
    selectedCampus,
    selectedCampusId,
    setSelectedCampusId,
    ecosystem,
    navigate,
    addToCart,
    cancelOrder,
    searchQuery,
    setSearchQuery,
  } = useApp();

  const myOrders = ecosystem.orders.filter(
    (o) => o.userId === currentUser.id && o.status !== 'CANCELLED'
  );
  const manualSpent = (ecosystem.manualExpenses || [])
    .filter((e) => e.userId === currentUser.id)
    .reduce((s, e) => s + e.amount, 0);
  const weeklySpent = myOrders.reduce((s, o) => s + o.totalAmount, 0) + manualSpent;
  const weeklyRemaining = Math.max(0, (currentUser.weeklyBudget || 700) - weeklySpent);
  const campusCravings = ecosystem.cravings.filter((c) => c.campusId === selectedCampusId);
  const campusDrops = ecosystem.foodDrops.filter((d) => d.campusId === selectedCampusId);
  const campusPosts = ecosystem.communityPosts.filter((p) => p.campusId === selectedCampusId);

  const affordablePicks = ecosystem.menuItems
    .filter(
      (m) =>
        m.isAvailable &&
        m.price <= 99 &&
        (currentUser.dietaryPreference !== 'VEG' || m.isVeg)
    )
    .slice(0, 4);

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-10">
      {/* Greeting & Campus Selector */}
      <div className="bg-white rounded-[26px] p-6 sm:p-8 border border-black/5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#FC4C02]">
            Student Dashboard · {currentUser.verificationStatus === 'SIMULATED_VERIFIED' ? 'Verified Student (Demo)' : 'Pending'}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#242424] mt-1">
            Hey {currentUser.name.split(' ')[0]}, ready to eat smart?
          </h1>
          <p className="text-sm text-[#686868] mt-1">
            {selectedCampus.collegeName} — {selectedCampus.campusName} · {currentUser.hostelBlock || 'Campus Hub'}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
          <div className="flex items-center gap-2 bg-[#FFF8F4] px-3.5 py-2.5 rounded-xl border border-black/8">
            <MapPin size={16} className="text-[#FC4C02] shrink-0" />
            <select
              value={selectedCampusId}
              onChange={(e) => setSelectedCampusId(e.target.value)}
              className="bg-transparent text-sm font-semibold focus:outline-none cursor-pointer"
            >
              {ecosystem.campuses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.collegeName}
                </option>
              ))}
            </select>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              navigate('/discover');
            }}
            className="flex items-center gap-2 bg-[#FFF8F4] px-3.5 py-2.5 rounded-xl border border-black/8 sm:w-64"
          >
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search dishes under ₹99..."
              className="bg-transparent text-sm w-full focus:outline-none"
            />
            <button type="submit" className="text-xs font-bold text-[#FC4C02] cursor-pointer">
              Go
            </button>
          </form>
        </div>
      </div>

      {/* All 6 Student-Facing Module Access Tiles + Partner Link */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {[
          { label: 'Food Discovery', sub: `${ecosystem.menuItems.length} campus dishes`, path: '/discover', icon: Compass },
          { label: 'Campus Crave', sub: `${campusDrops.length} drops · ${campusCravings.length} pools`, path: '/campus-crave', icon: Flame },
          { label: 'AI Food Buddy', sub: 'Meal & budget AI', path: '/ai-assistant', icon: Bot },
          { label: 'Student Pass', sub: `${currentUser.rewardPoints} pts`, path: '/student-pass', icon: TicketPercent },
          { label: 'Community', sub: `${campusPosts.length} posts & polls`, path: '/community', icon: Users },
          { label: 'Smart Budget', sub: `₹${weeklyRemaining} left`, path: '/budget', icon: Wallet },
        ].map((tile) => {
          const Icon = tile.icon;
          return (
            <button
              key={tile.path}
              onClick={() => navigate(tile.path)}
              className="bg-white hover:bg-[#FFF0E8] rounded-[22px] p-4 border border-black/5 shadow-sm text-left transition-colors cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-[#FFF0E8] text-[#FC4C02] flex items-center justify-center mb-3">
                <Icon size={20} />
              </div>
              <p className="font-bold text-sm text-[#242424]">{tile.label}</p>
              <p className="text-xs text-[#686868] mt-0.5 tabular-nums">{tile.sub}</p>
            </button>
          );
        })}
      </div>

      {/* Budget & Trending Cravings Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white rounded-[24px] p-6 border border-black/5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#242424]">Weekly Budget Pulse</h2>
              <button
                onClick={() => navigate('/budget')}
                className="text-xs font-bold text-[#FC4C02] hover:underline cursor-pointer"
              >
                Full analytics →
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3 mt-5 tabular-nums">
              <div className="p-3 rounded-2xl bg-[#FFF8F4]">
                <p className="text-[11px] text-[#686868]">Budget</p>
                <p className="text-lg font-extrabold text-[#242424]">₹{currentUser.weeklyBudget || 700}</p>
              </div>
              <div className="p-3 rounded-2xl bg-[#FFF8F4]">
                <p className="text-[11px] text-[#686868]">Spent</p>
                <p className="text-lg font-extrabold text-[#FC4C02]">₹{weeklySpent}</p>
              </div>
              <div className="p-3 rounded-2xl bg-[#ECFDF5]">
                <p className="text-[11px] text-[#16A36A]">Remaining</p>
                <p className="text-lg font-extrabold text-[#16A36A]">₹{weeklyRemaining}</p>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-black/5 flex items-center justify-between text-xs">
            <button
              onClick={() => navigate('/community')}
              className="font-semibold text-[#242424] hover:text-[#FC4C02] flex items-center gap-1.5 cursor-pointer"
            >
              <Users size={15} className="text-[#FC4C02]" /> Campus Polls &amp; Hostel Groups
            </button>
            <button
              onClick={() => navigate('/orders')}
              className="font-semibold text-[#686868] hover:text-[#242424] cursor-pointer"
            >
              {myOrders.length} active orders →
            </button>
          </div>
        </div>

        <div className="lg:col-span-7 bg-[#FFF0E8] rounded-[24px] p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-[#242424]">
                Trending on {selectedCampus.collegeName}
              </h2>
              <button
                onClick={() => navigate('/campus-crave')}
                className="text-xs font-bold text-[#FC4C02] hover:underline cursor-pointer"
              >
                Post or Join Craving →
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {campusCravings.slice(0, 2).map((c) => (
                <div
                  key={c.id}
                  onClick={() => navigate('/campus-crave')}
                  className="bg-white rounded-2xl p-4 shadow-sm cursor-pointer hover:shadow-md transition-all"
                >
                  <p className="text-xs font-bold text-[#FC4C02]">{c.status.replace('_', ' ')}</p>
                  <p className="font-bold text-sm text-[#242424] mt-1">{c.dishName}</p>
                  <p className="text-xs text-[#686868] mt-1 tabular-nums">
                    {c.interestedCount} students interested · {c.preferredTime}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Affordable Meals Grid */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-xl font-bold text-[#242424]">
            Affordable Meals Under ₹99 {currentUser.dietaryPreference === 'VEG' ? '(Pure Veg)' : ''}
          </h2>
          <button
            onClick={() => navigate('/discover')}
            className="text-sm font-bold text-[#FC4C02] hover:underline cursor-pointer"
          >
            Browse all {ecosystem.menuItems.length} dishes →
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {affordablePicks.map((item) => (
            <div
              key={item.id}
              className="group bg-white rounded-[22px] overflow-hidden border border-black/5 shadow-sm flex flex-col justify-between"
            >
              <div onClick={() => navigate(`/food/${item.id}`)} className="cursor-pointer">
                <DishVisual item={item} className="h-36 w-full" />
                <div className="p-4">
                  <h3 className="font-bold text-sm text-[#242424] line-clamp-1">{item.name}</h3>
                  <p className="text-xs text-[#686868] mt-0.5 line-clamp-1">{item.restaurantName}</p>
                </div>
              </div>
              <div className="px-4 pb-4 flex items-center justify-between">
                <span className="font-extrabold text-sm tabular-nums">₹{item.price}</span>
                <button
                  onClick={() => addToCart(item)}
                  className="px-3 py-1.5 rounded-xl bg-[#FFF0E8] hover:bg-[#FC4C02] text-[#FC4C02] hover:text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  + Add
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Recent Orders */}
      {myOrders.length > 0 && (
        <div className="bg-white rounded-[24px] p-6 border border-black/5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-bold text-[#242424]">Recent Orders</h2>
            <button
              onClick={() => navigate('/orders')}
              className="text-xs font-bold text-[#FC4C02] hover:underline cursor-pointer"
            >
              View order history →
            </button>
          </div>
          <div className="divide-y divide-black/5">
            {myOrders.slice(0, 3).map((ord) => {
              const canCancel = ord.status !== 'DELIVERED' && ord.status !== 'CANCELLED';
              return (
                <div
                  key={ord.id}
                  onClick={() => navigate(`/orders/${ord.id}`)}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer hover:bg-[#FFF8F4] px-2 rounded-xl"
                >
                  <div>
                    <p className="font-bold text-sm text-[#242424]">{ord.restaurantName}</p>
                    <p className="text-xs text-[#686868]">
                      {ord.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-xs tabular-nums">
                    <span className="font-semibold text-[#16A36A]">{ord.status.replace(/_/g, ' ')}</span>
                    <span className="font-extrabold text-sm text-[#242424]">₹{ord.totalAmount}</span>
                    {canCancel && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void cancelOrder(ord.id);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export const ProfilePage: React.FC = () => {
  const {
    currentUser,
    selectedCampus,
    demoAccounts,
    backendMode,
    isDemoModeEnabled,
    switchDemoUser,
    resendVerificationEmail,
    logout,
    navigate,
  } = useApp();

  return (
    <div className="max-w-[900px] mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="bg-white rounded-[26px] p-7 border border-black/8 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-[#FFF0E8] text-[#FC4C02] flex items-center justify-center font-display text-xl font-extrabold">
              {currentUser.name.charAt(0)}
            </div>
            <div>
              <h1 className="font-display text-2xl font-extrabold text-[#242424]">{currentUser.name}</h1>
              <p className="text-xs text-[#686868] mt-0.5">
                {currentUser.email} · {currentUser.role.replace('_', ' ')}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <p className="text-xs font-semibold text-[#16A36A] flex items-center gap-1">
                  <CheckCircle2 size={13} /> {currentUser.verificationStatus === 'SIMULATED_VERIFIED' ? 'Verified' : 'Pending Verification'} · {selectedCampus.collegeName}
                  {currentUser.collegeIdNumber ? ` (${currentUser.collegeIdNumber})` : ''}
                </p>
                {currentUser.emailVerified === false && (
                  <button
                    type="button"
                    onClick={() => void resendVerificationEmail(currentUser.email)}
                    className="px-2.5 py-0.5 rounded-full bg-[#FFF0E8] text-[#FC4C02] text-[11px] font-bold hover:bg-[#FC4C02] hover:text-white transition-colors cursor-pointer"
                  >
                    Verify Email
                  </button>
                )}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              onClick={() => navigate('/onboarding')}
              className="px-4 py-2 rounded-xl bg-[#FFF0E8] text-[#FC4C02] text-xs font-bold cursor-pointer"
            >
              Edit Preferences
            </button>
            <button
              onClick={() => navigate('/orders')}
              className="px-4 py-2 rounded-xl bg-[#FFF8F4] text-[#242424] text-xs font-bold border border-black/8 cursor-pointer"
            >
              My Orders
            </button>
            <button
              onClick={() => void logout()}
              className="px-4 py-2 rounded-xl bg-black/5 text-[#242424] text-xs font-bold cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6 pt-6 border-t border-black/8 tabular-nums">
          <div>
            <p className="text-xs text-[#686868]">Dietary Mode</p>
            <p className="font-bold text-sm mt-0.5">{currentUser.dietaryPreference}</p>
          </div>
          <div>
            <p className="text-xs text-[#686868]">Weekly Budget</p>
            <p className="font-bold text-sm mt-0.5">₹{currentUser.weeklyBudget || 700}</p>
          </div>
          <div>
            <p className="text-xs text-[#686868]">Student Pass</p>
            <p className="font-bold text-sm mt-0.5 text-[#16A36A]">
              {currentUser.studentPassActive ? 'Active' : 'Standard'}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#686868]">Reward Points</p>
            <p className="font-bold text-sm mt-0.5 text-[#FC4C02]">{currentUser.rewardPoints} pts</p>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-black/5 flex items-center justify-between text-xs text-[#686868]">
          <span>Hostel / Pickup: <strong className="text-[#242424]">{currentUser.hostelBlock || 'Campus Hub'}</strong></span>
          <span>Backend: <strong className="text-[#242424]">{backendMode === 'MONGODB_LIVE' ? 'MongoDB Atlas Live' : 'Local Persistent Demo'}</strong></span>
        </div>
      </div>

      {/* Role Switcher Panel */}
      {isDemoModeEnabled && (
        <div className="bg-white rounded-[26px] p-7 border border-black/8 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#FC4C02] mb-2">
            <Sparkles size={14} /> Demo Account Switcher
          </div>
          <p className="text-sm text-[#686868] mb-4">
            Switch between Student, Restaurant Partner, Campus Admin, and Platform Admin accounts to test all 7 modules.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {demoAccounts.map((u) => (
              <button
                key={u.id}
                onClick={() => {
                  switchDemoUser(u.id);
                  if (u.role === 'RESTAURANT_PARTNER') navigate('/restaurant/dashboard');
                  else if (u.role === 'CAMPUS_ADMIN') navigate('/campus-admin');
                  else if (u.role === 'PLATFORM_ADMIN') navigate('/admin');
                }}
                className={`p-3.5 rounded-2xl border text-left transition-colors cursor-pointer ${currentUser.id === u.id
                  ? 'bg-[#FFF0E8] border-[#FC4C02]'
                  : 'bg-[#FFF8F4] border-black/5 hover:border-[#FC4C02]/40'
                  }`}
              >
                <p className="font-bold text-sm text-[#242424] truncate">{u.name}</p>
                <p className="text-xs text-[#686868] mt-0.5">{u.role.replace('_', ' ')}</p>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
