import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  GraduationCap,
  KeyRound,
  Loader2,
  Shield,
  ShieldCheck,
  Store,
  X,
} from 'lucide-react';
import { getRoleDashboardPath, useApp } from '../context/AppContext.tsx';
import type { DemoUser, UserRole } from '../types/swiggy.ts';

interface RoleMeta {
  role: UserRole;
  label: string;
  subtitle: string;
  badgeClass: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}

const ROLE_ORDER: RoleMeta[] = [
  {
    role: 'STUDENT',
    label: 'Student',
    subtitle: 'Food discovery, AI Buddy, Campus Crave, Student Pass & Budget',
    badgeClass: 'bg-[#FFF0E8] text-[#FC4C02]',
    icon: GraduationCap,
  },
  {
    role: 'RESTAURANT_PARTNER',
    label: 'Restaurant Partner',
    subtitle: 'Menu management, incoming orders, campus demand & offers',
    badgeClass: 'bg-amber-50 text-amber-800',
    icon: Store,
  },
  {
    role: 'CAMPUS_ADMIN',
    label: 'Campus Admin',
    subtitle: 'Student ID verification, campus events & community moderation',
    badgeClass: 'bg-emerald-50 text-emerald-700',
    icon: ShieldCheck,
  },
  {
    role: 'PLATFORM_ADMIN',
    label: 'Platform Admin',
    subtitle: 'Colleges, partner approvals, platform campaigns & audit logs',
    badgeClass: 'bg-slate-100 text-slate-800',
    icon: Shield,
  },
];

export const DemoLoginModal: React.FC = () => {
  const {
    demoModalOpen,
    setDemoModalOpen,
    demoAccounts,
    currentUser,
    isAuthenticated,
    isDemoModeEnabled,
    ecosystem,
    switchDemoUser,
    navigate,
  } = useApp();

  const [loadingUserId, setLoadingUserId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!demoModalOpen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDemoModalOpen(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [demoModalOpen, setDemoModalOpen]);

  if (!demoModalOpen) return null;

  const primaryByRole = ROLE_ORDER.map((meta) => {
    const account = demoAccounts.find((u) => u.role === meta.role);
    return { meta, account };
  });

  const primaryIds = new Set(primaryByRole.map((entry) => entry.account?.id).filter(Boolean));
  const secondaryAccounts = demoAccounts.filter((u) => !primaryIds.has(u.id));

  const handleDemoSignIn = async (user: DemoUser) => {
    if (loadingUserId) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoadingUserId(user.id);
    try {
      const result = await switchDemoUser(user.id, { redirectToDashboard: true });
      if (!result.ok) {
        setErrorMsg(result.error || 'Unable to authenticate demo account.');
        return;
      }
      const targetUser = result.user || user;
      setSuccessMsg(`Signed in as ${targetUser.name}. Opening ${getRoleDashboardPath(targetUser)}...`);
      setTimeout(() => {
        setDemoModalOpen(false);
        setSuccessMsg(null);
      }, 220);
    } finally {
      setLoadingUserId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/55 backdrop-blur-xs"
      onClick={() => setDemoModalOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Demo Login — Select Role"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[680px] max-h-[90vh] overflow-y-auto bg-white text-[#242424] rounded-[24px] shadow-2xl border border-black/10 p-6 sm:p-8 space-y-5"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FFF0E8] text-[#FC4C02] text-[11px] font-bold uppercase tracking-wider">
              <KeyRound size={12} /> Hackathon Demo Access
            </span>
            <h2 className="font-display text-2xl font-extrabold text-[#242424] mt-2">
              Instant Role Demo Login
            </h2>
            <p className="text-sm text-[#686868] mt-1">
              Sign in with one click using seeded accounts across all four roles via backend JWT authentication — no registration needed.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDemoModalOpen(false)}
            aria-label="Close Demo Login"
            className="p-2 rounded-full hover:bg-black/5 text-[#686868] hover:text-[#242424] cursor-pointer shrink-0"
          >
            <X size={20} />
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
            <AlertCircle size={15} className="shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
            <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        {!isDemoModeEnabled || demoAccounts.length === 0 ? (
          <div className="p-5 rounded-2xl bg-[#FFF8F4] border border-black/8 text-sm text-[#686868] space-y-3">
            <p className="font-semibold text-[#242424]">
              Public demo switcher is disabled in this environment.
            </p>
            <p>Please sign in with your registered Student or Restaurant Partner account.</p>
            <button
              type="button"
              onClick={() => {
                setDemoModalOpen(false);
                navigate('/login');
              }}
              className="px-4 py-2 rounded-xl bg-[#FC4C02] text-white text-xs font-bold cursor-pointer"
            >
              Open Sign In
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {primaryByRole.map(({ meta, account }) => {
                if (!account) return null;
                const Icon = meta.icon;
                const isActive = isAuthenticated && currentUser.id === account.id;
                const isBusy = loadingUserId === account.id;
                const campusName =
                  ecosystem.campuses.find((c) => c.id === account.campusId)?.collegeName ||
                  account.campusId;

                return (
                  <button
                    key={account.id}
                    type="button"
                    disabled={Boolean(loadingUserId)}
                    onClick={() => void handleDemoSignIn(account)}
                    className={`group text-left p-4 rounded-2xl border transition-all cursor-pointer disabled:opacity-60 ${
                      isActive
                        ? 'bg-[#FFF0E8] border-[#FC4C02] ring-2 ring-[#FC4C02]/20'
                        : 'bg-[#FFF8F4] border-black/8 hover:border-[#FC4C02]/50 hover:bg-white hover:shadow-md'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${meta.badgeClass}`}
                      >
                        <Icon size={12} /> {meta.label}
                      </span>
                      {isBusy ? (
                        <Loader2 size={15} className="animate-spin text-[#FC4C02]" />
                      ) : (
                        <span className="text-[11px] font-bold text-[#FC4C02] group-hover:translate-x-0.5 transition-transform">
                          {isActive ? 'Active' : 'Enter →'}
                        </span>
                      )}
                    </div>
                    <p className="font-display font-bold text-sm text-[#242424] mt-3 truncate">
                      {account.name}
                    </p>
                    <p className="text-[11px] font-mono-num text-[#686868] truncate mt-0.5">
                      {account.email}
                    </p>
                    <p className="text-xs text-[#686868] mt-2 leading-snug line-clamp-2">
                      {meta.subtitle}
                    </p>
                    <p className="text-[10px] font-semibold text-[#242424]/70 mt-2">
                      Campus: {campusName} · Demo password: <code className="font-mono-num">demo123</code>
                    </p>
                  </button>
                );
              })}
            </div>

            {secondaryAccounts.length > 0 && (
              <div className="pt-3 border-t border-black/8">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#686868] mb-2">
                  Additional Seeded Campus Accounts
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {secondaryAccounts.map((acc) => {
                    const isBusy = loadingUserId === acc.id;
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        disabled={Boolean(loadingUserId)}
                        onClick={() => void handleDemoSignIn(acc)}
                        className="text-left p-2.5 rounded-xl bg-[#FFF8F4] hover:bg-white border border-black/8 hover:border-[#FC4C02]/40 transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold text-xs text-[#242424] truncate">{acc.name}</span>
                          {isBusy && <Loader2 size={12} className="animate-spin text-[#FC4C02] shrink-0" />}
                        </div>
                        <p className="text-[10px] text-[#686868] truncate mt-0.5">
                          {acc.role.replace(/_/g, ' ')}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-black/8 text-[11px] text-[#686868]">
          <span>Standard accounts can also register or sign in manually.</span>
          <button
            type="button"
            onClick={() => {
              setDemoModalOpen(false);
              navigate('/login');
            }}
            className="font-bold text-[#FC4C02] hover:underline cursor-pointer"
          >
            Go to Full Sign In Panel →
          </button>
        </div>
      </div>
    </div>
  );
};
