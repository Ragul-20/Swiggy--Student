import React, { useState } from 'react';
import {
  Bell,
  ChevronDown,
  Compass,
  Flame,
  Home,
  KeyRound,
  LogOut,
  Menu,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  User,
  X,
} from 'lucide-react';
import { getRoleDashboardPath, useApp } from '../context/AppContext.tsx';
import { DemoLoginModal } from './DemoLoginModal.tsx';

export const BrandLogo: React.FC<{ inverted?: boolean }> = ({ inverted = false }) => (
  <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
    <span
      className={`w-9 h-9 rounded-xl flex items-center justify-center shadow-sm ${inverted ? 'bg-white text-[#FC4C02]' : 'bg-[#FC4C02] text-white'
        }`}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 3C7.5 3 4 6.4 4 10.6C4 14.3 6.9 17.5 11 20.5C11.6 20.9 12.4 20.9 13 20.5C17.1 17.5 20 14.3 20 10.6C20 6.4 16.5 3 12 3Z"
          fill="currentColor"
        />
        <path d="M8.5 10.5L12 8.5L15.5 10.5L12 12.5L8.5 10.5Z" fill={inverted ? '#FC4C02' : '#FFFFFF'} />
        <path d="M9.5 12V14.2C9.5 14.9 10.6 15.5 12 15.5C13.4 15.5 14.5 14.9 14.5 14.2V12" stroke={inverted ? '#FC4C02' : '#FFFFFF'} strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    </span>
    <span className={`font-display text-lg font-extrabold tracking-tight ${inverted ? 'text-white' : 'text-[#242424]'}`}>
      Swiggy Student
    </span>
  </span>
);

export const LayoutShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    currentPath,
    navigate,
    currentUser,
    isAuthenticated,
    selectedCampusId,
    ecosystem,
    demoAccounts,
    backendMode,
    switchDemoUser,
    isDemoModeEnabled,
    openDemoModal,
    logout,
    cartCount,
    toasts,
    markAllNotificationsRead,
    resetDemoData,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const cleanPath = currentPath.split('?')[0].replace(/\/+$/, '') || '/';
  const isAuthOverlayPath = [
    '/login',
    '/signup',
    '/register/student',
    '/register/partner',
    '/reset-password',
  ].includes(cleanPath);
  const isHeroHome = cleanPath === '/' || isAuthOverlayPath || !isAuthenticated;

  const scopedNotifications = isAuthenticated
    ? ecosystem.notifications.filter(
      (n) =>
        (n.userId === 'ALL' || n.userId === currentUser.id) &&
        (n.campusId === selectedCampusId || n.campusId === 'ALL')
    )
    : [];
  const unreadCount = scopedNotifications.filter((n) => !n.read).length;

  const navLinks = !isAuthenticated
    ? [
      { label: 'Explore Food', path: '/discover' },
      { label: 'Campus Crave', path: '/campus-crave' },
      { label: 'AI Buddy', path: '/ai-assistant' },
      { label: 'For Partners', path: '/register/partner' },
    ]
    : currentUser.role === 'RESTAURANT_PARTNER'
      ? [
        { label: 'Dashboard', path: '/restaurant/dashboard' },
        { label: 'Campus Demand', path: '/restaurant/campus-demand' },
        { label: 'Create Drop', path: '/restaurant/create-drop' },
        { label: 'Offers', path: '/restaurant/offers' },
        { label: 'Menu', path: '/restaurant/menu' },
        { label: 'Orders', path: '/restaurant/orders' },
      ]
      : currentUser.role === 'CAMPUS_ADMIN'
        ? [
          { label: 'Campus Console', path: '/campus-admin' },
          { label: 'Campus Crave', path: '/campus-crave' },
          { label: 'Community', path: '/community' },
          { label: 'Campuses', path: '/campuses' },
          { label: 'Support', path: '/support' },
        ]
        : currentUser.role === 'PLATFORM_ADMIN'
          ? [
            { label: 'Platform Ops', path: '/admin' },
            { label: 'Campuses', path: '/campuses' },
            { label: 'Support', path: '/support' },
            { label: 'Settings', path: '/settings' },
          ]
          : [
            { label: 'Dashboard', path: '/home' },
            { label: 'Explore Food', path: '/discover' },
            { label: 'Campus Crave', path: '/campus-crave' },
            { label: 'My Orders', path: '/orders' },
            { label: 'AI Buddy', path: '/ai-assistant' },
            { label: 'Student Pass', path: '/student-pass' },
            { label: 'Community', path: '/community' },
          ];

  const mobileTabs = !isAuthenticated
    ? [
      { label: 'Home', path: '/', icon: Home },
      { label: 'Discover', path: '/discover', icon: Compass },
      { label: 'Crave', path: '/campus-crave', icon: Flame },
      { label: 'Partner', path: '/register/partner', icon: Store },
      { label: 'Sign In', path: '/login', icon: User },
    ]
    : currentUser.role === 'RESTAURANT_PARTNER'
      ? [
        { label: 'Kitchen', path: '/restaurant/dashboard', icon: Store },
        { label: 'Demand', path: '/restaurant/campus-demand', icon: Flame },
        { label: 'Menu', path: '/restaurant/menu', icon: Compass },
        { label: 'Orders', path: '/restaurant/orders', icon: ShoppingBag },
        { label: 'Profile', path: '/profile', icon: User },
      ]
      : currentUser.role === 'CAMPUS_ADMIN'
        ? [
          { label: 'Console', path: '/campus-admin', icon: ShieldCheck },
          { label: 'Crave', path: '/campus-crave', icon: Flame },
          { label: 'Community', path: '/community', icon: Compass },
          { label: 'Alerts', path: '/notifications', icon: Bell },
          { label: 'Profile', path: '/profile', icon: User },
        ]
        : currentUser.role === 'PLATFORM_ADMIN'
          ? [
            { label: 'Platform', path: '/admin', icon: ShieldCheck },
            { label: 'Campuses', path: '/campuses', icon: Compass },
            { label: 'Alerts', path: '/notifications', icon: Bell },
            { label: 'Support', path: '/support', icon: Sparkles },
            { label: 'Profile', path: '/profile', icon: User },
          ]
          : [
            { label: 'Home', path: '/home', icon: Home },
            { label: 'Discover', path: '/discover', icon: Compass },
            { label: 'Crave', path: '/campus-crave', icon: Flame },
            { label: 'My Orders', path: '/orders', icon: Receipt },
            { label: 'Profile', path: '/profile', icon: User },
          ];

  const handleRolePick = (userId: string) => {
    switchDemoUser(userId, { redirectToDashboard: true });
    setRoleMenuOpen(false);
  };

  const roleDashboardPath = getRoleDashboardPath(currentUser);
  const primaryCta = !isAuthenticated
    ? { label: 'Create Account', path: '/signup' }
    : currentUser.role === 'RESTAURANT_PARTNER'
      ? { label: '+ Food Drop', path: '/restaurant/create-drop' }
      : currentUser.role === 'CAMPUS_ADMIN'
        ? { label: 'Campus Console', path: '/campus-admin' }
        : currentUser.role === 'PLATFORM_ADMIN'
          ? { label: 'Platform Ops', path: '/admin' }
          : cleanPath === '/'
            ? { label: 'Dashboard', path: '/home' }
            : { label: 'My Budget', path: '/budget' };

  return (
    <div className="min-h-screen flex flex-col bg-[#FFF8F4] text-[#242424] overflow-x-clip">
      {/* Sticky Top Header (Swiggy-aligned Flexbox Navbar) */}
      <header
        className={`sticky top-0 z-40 w-full transition-colors duration-200 ${isHeroHome
          ? 'bg-[#FC4C02]/95 backdrop-blur-md text-white border-b border-white/15'
          : 'bg-white/95 backdrop-blur-md text-[#242424] border-b border-black/8 shadow-[0_1px_12px_rgba(0,0,0,0.04)]'
          }`}
      >
        <div className="max-w-[1250px] mx-auto px-4 sm:px-6 xl:px-8 h-[72px] flex items-center justify-between gap-3 lg:gap-4 xl:gap-6">
          {/* Left: Brand Wordmark */}
          <button
            onClick={() => navigate('/')}
            className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded-xl cursor-pointer shrink-0 transition-opacity duration-200 hover:opacity-95"
          >
            <BrandLogo inverted={isHeroHome} />
          </button>

          {/* Right-Center Navigation + Far-Right Auth/Actions */}
          <div className="flex items-center gap-3 lg:gap-4 xl:gap-7 min-w-0">
              <nav
              className={`hidden lg:flex items-center text-[13px] xl:text-sm font-semibold ${
                navLinks.length > 5
                  ? 'gap-2.5 xl:gap-4'
                  : navLinks.length > 4
                    ? 'gap-3 xl:gap-5'
                    : 'gap-3.5 xl:gap-6'
              }`}
            >
              {navLinks.map((link) => {
                const active =
                  currentPath === link.path ||
                  (link.path === '/orders' && currentPath.startsWith('/orders/')) ||
                  (link.path === '/restaurant/dashboard' && currentPath.startsWith('/restaurant'));
                return (
                  <button
                    key={link.path}
                    onClick={() => navigate(link.path)}
                    className={`whitespace-nowrap shrink-0 px-1 py-2 border-b-2 inline-flex items-center gap-1.5 transition-all duration-200 cursor-pointer ${isHeroHome
                      ? active
                        ? 'border-white text-white'
                        : 'border-transparent text-white/90 hover:text-white hover:border-white/60'
                      : active
                        ? 'border-[#FC4C02] text-[#FC4C02]'
                        : 'border-transparent text-[#242424]/80 hover:text-[#FC4C02] hover:border-[#FC4C02]/40'
                      }`}
                  >
                    {link.path === '/orders' && <Receipt size={15} className="shrink-0" />}
                    {link.label}
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center gap-2 xl:gap-3 shrink-0">
            {isAuthenticated && currentUser.role === 'STUDENT' && (
              <button
                onClick={() => navigate('/cart')}
                aria-label="Open Cart"
                className={`relative inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${isHeroHome
                  ? 'bg-white/15 text-white hover:bg-white/25'
                  : 'bg-[#FFF0E8] text-[#FC4C02] hover:bg-[#FFE3D3]'
                  }`}
              >
                <ShoppingBag size={16} />
                <span className="tabular-nums">{cartCount}</span>
              </button>
            )}

            {isAuthenticated && (
              <div className="relative hidden sm:block">
                <button
                  onClick={() => {
                    setNotifOpen((v) => !v);
                    setRoleMenuOpen(false);
                  }}
                  aria-label="Notifications"
                  className={`relative p-2 rounded-xl transition-colors cursor-pointer ${isHeroHome ? 'hover:bg-white/15 text-white' : 'hover:bg-black/5 text-[#242424]'
                    }`}
                >
                  <Bell size={18} />
                  {unreadCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#16A36A]" />
                  )}
                </button>
                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 bg-white text-[#242424] rounded-2xl shadow-xl border border-black/8 p-4 z-50">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-sm font-bold">Campus Alerts</span>
                      <button
                        onClick={() => {
                          void markAllNotificationsRead();
                          setNotifOpen(false);
                        }}
                        className="text-xs font-semibold text-[#FC4C02] hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    </div>
                    <div className="space-y-2.5 max-h-64 overflow-y-auto">
                      {scopedNotifications.length === 0 ? (
                        <p className="text-xs text-[#686868] py-3 text-center">No alerts for this campus yet.</p>
                      ) : (
                        scopedNotifications.slice(0, 5).map((n) => (
                          <div key={n.id} className="p-2.5 rounded-xl bg-[#FFF8F4] text-xs">
                            <p className="font-semibold text-[#242424]">{n.title}</p>
                            <p className="text-[#686868] mt-0.5 leading-relaxed">{n.message}</p>
                          </div>
                        ))
                      )}
                    </div>
                    <button
                      onClick={() => {
                        setNotifOpen(false);
                        navigate('/notifications');
                      }}
                      className="mt-3 w-full py-2 rounded-xl bg-[#FFF0E8] text-[#FC4C02] text-xs font-bold cursor-pointer"
                    >
                      View All Notifications →
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Authenticated Account Dropdown vs Logged-Out Sign In */}
            {isAuthenticated ? (
              <div className="relative hidden md:block">
                <button
                  onClick={() => {
                    setRoleMenuOpen((v) => !v);
                    setNotifOpen(false);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${isHeroHome
                    ? 'bg-white/15 text-white hover:bg-white/25'
                    : 'bg-black/5 text-[#242424] hover:bg-black/10'
                    }`}
                >
                  <span className="max-w-[110px] truncate">{currentUser.name.split(' ')[0]}</span>
                  <ChevronDown size={14} />
                </button>
                {roleMenuOpen && (
                  <div className="absolute right-0 mt-2 w-72 bg-white text-[#242424] rounded-2xl shadow-xl border border-black/8 p-3 z-50 space-y-2.5">
                    <div className="px-2.5 py-2 rounded-xl bg-[#FFF8F4] text-xs space-y-0.5">
                      <p className="font-bold text-[#242424] truncate">{currentUser.name}</p>
                      <p className="text-[#686868] truncate">{currentUser.email}</p>
                      <p className="text-[10px] font-bold text-[#FC4C02] uppercase">
                        {currentUser.role.replace(/_/g, ' ')} ·{' '}
                        {backendMode === 'MONGODB_LIVE' ? 'MongoDB' : 'Local Demo'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                      <button
                        onClick={() => {
                          setRoleMenuOpen(false);
                          navigate(roleDashboardPath);
                        }}
                        className="text-xs font-semibold text-[#FC4C02] hover:underline cursor-pointer"
                      >
                        Dashboard
                      </button>
                      <button
                        onClick={() => {
                          setRoleMenuOpen(false);
                          navigate('/profile');
                        }}
                        className="text-xs font-semibold text-[#242424] hover:underline cursor-pointer"
                      >
                        Profile
                      </button>
                      <button
                        onClick={() => {
                          setRoleMenuOpen(false);
                          navigate('/settings');
                        }}
                        className="text-xs font-semibold text-[#242424] hover:underline cursor-pointer"
                      >
                        Settings
                      </button>
                      <button
                        onClick={() => {
                          setRoleMenuOpen(false);
                          void logout();
                        }}
                        className="inline-flex items-center gap-1 text-xs text-red-600 font-semibold hover:underline cursor-pointer"
                      >
                        <LogOut size={12} /> Logout
                      </button>
                    </div>

                    {isDemoModeEnabled && (
                      <div className="border-t border-black/8 pt-2">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#686868] px-1 mb-1.5">
                          Demo Switcher (Dev Only)
                        </p>
                        <div className="space-y-1 max-h-48 overflow-y-auto">
                          {demoAccounts.map((u) => (
                            <button
                              key={u.id}
                              onClick={() => handleRolePick(u.id)}
                              className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs transition-colors flex items-center justify-between cursor-pointer ${currentUser.id === u.id
                                ? 'bg-[#FFF0E8] text-[#FC4C02] font-semibold'
                                : 'hover:bg-[#FFF8F4] text-[#242424]'
                                }`}
                            >
                              <span className="truncate pr-2">{u.name}</span>
                              <span className="text-[10px] text-[#686868] shrink-0">
                                {u.role.replace('_PARTNER', '').replace('_ADMIN', ' ADMIN')}
                              </span>
                            </button>
                          ))}
                        </div>
                        <button
                          onClick={() => {
                            setRoleMenuOpen(false);
                            void resetDemoData();
                          }}
                          className="mt-2 w-full text-center text-[11px] text-[#686868] hover:text-[#242424] cursor-pointer"
                        >
                          Reset Demo State
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <>
                {isDemoModeEnabled && (
                  <button
                    type="button"
                    onClick={openDemoModal}
                    className={`hidden sm:inline-flex items-center gap-1.5 px-3 xl:px-4 py-2 xl:py-2.5 rounded-xl text-xs xl:text-sm font-bold whitespace-nowrap shrink-0 transition-all duration-200 cursor-pointer ${isHeroHome
                      ? 'bg-white text-[#FC4C02] hover:bg-[#FFF8F4] hover:-translate-y-0.5 shadow-xs'
                      : 'bg-[#FFF0E8] text-[#FC4C02] border border-[#FC4C02]/25 hover:bg-[#FFE3D3] hover:-translate-y-0.5'
                      }`}
                  >
                    <KeyRound size={14} /> Demo Login
                  </button>
                )}
                <button
                  onClick={() => navigate('/login')}
                  className={`hidden sm:inline-flex items-center px-3 xl:px-4 py-2 xl:py-2.5 rounded-xl text-xs xl:text-sm font-bold whitespace-nowrap shrink-0 transition-all duration-200 cursor-pointer ${isHeroHome
                    ? 'bg-white/15 text-white border border-white/25 hover:bg-white/25 hover:-translate-y-0.5'
                    : 'bg-[#FFF0E8] text-[#FC4C02] hover:bg-[#FFE3D3] hover:-translate-y-0.5'
                    }`}
                >
                  Sign In
                </button>
              </>
            )}

            <button
              onClick={() => navigate(primaryCta.path)}
              className={`hidden sm:inline-flex items-center px-3 xl:px-4 py-2 xl:py-2.5 rounded-xl text-xs xl:text-sm font-bold whitespace-nowrap shrink-0 transition-all duration-200 shadow-xs cursor-pointer ${isHeroHome
                ? 'bg-[#242424] text-white hover:bg-black hover:-translate-y-0.5'
                : 'bg-[#FC4C02] text-white hover:bg-[#E9440A] hover:-translate-y-0.5'
                }`}
            >
              {primaryCta.label}
            </button>

            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle Menu"
              className={`lg:hidden p-2 rounded-xl cursor-pointer ${isHeroHome ? 'text-white hover:bg-white/15' : 'text-[#242424] hover:bg-black/5'
                }`}
            >
              {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
            </div>
          </div>
        </div>

        {/* Mobile Drawer (strictly scoped by authentication & role) */}
        {mobileMenuOpen && (
          <div className="lg:hidden bg-white text-[#242424] border-t border-black/8 px-4 py-4 space-y-2 shadow-lg max-h-[80vh] overflow-y-auto">
            {(!isAuthenticated
              ? [
                { label: 'Landing Home', path: '/' },
                { label: 'Sign In', path: '/login' },
                { label: 'Create Account', path: '/signup' },
                { label: 'Student Registration', path: '/register/student' },
                { label: 'Restaurant Partner Signup', path: '/register/partner' },
              ]
              : [
                ...navLinks,
                ...(currentUser.role === 'STUDENT'
                  ? [
                    { label: 'Smart Budget', path: '/budget' },
                    { label: 'Campus Hubs', path: '/campuses' },
                    { label: 'Partner Onboarding', path: '/restaurant/onboarding' },
                  ]
                  : []),
                { label: 'Notifications', path: '/notifications' },
                { label: 'Profile', path: '/profile' },
                { label: 'Settings', path: '/settings' },
                { label: 'Support & Help', path: '/support' },
              ]
            ).map((item) => (
              <button
                key={item.path}
                onClick={() => {
                  navigate(item.path);
                  setMobileMenuOpen(false);
                }}
                className={`block w-full text-left px-3 py-2.5 rounded-xl text-sm font-semibold cursor-pointer ${
                  currentPath === item.path ||
                  (item.path === '/orders' && currentPath.startsWith('/orders/'))
                    ? 'bg-[#FFF0E8] text-[#FC4C02]'
                    : 'hover:bg-[#FFF8F4]'
                }`}
              >
                {item.label}
              </button>
            ))}
            {!isAuthenticated && isDemoModeEnabled && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  openDemoModal();
                }}
                className="flex items-center gap-2 w-full text-left px-3 py-2.5 rounded-xl text-sm font-bold bg-[#FFF0E8] text-[#FC4C02] cursor-pointer"
              >
                <KeyRound size={15} /> Demo Login (4 Roles)
              </button>
            )}
            {isAuthenticated && (
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  void logout();
                }}
                className="block w-full text-left px-3 py-2.5 rounded-xl text-sm font-bold text-red-600 hover:bg-red-50 cursor-pointer"
              >
                Sign Out
              </button>
            )}
          </div>
        )}
      </header>

      {/* Main Page Content */}
      <main className="flex-1 pb-20 md:pb-0">{children}</main>

      {/* Footer */}
      <footer className="bg-[#1A1A1A] text-white/80 pt-14 pb-8 px-5 sm:px-8 mt-20">
        <div className="max-w-[1220px] mx-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-10">
          <div>
            <BrandLogo inverted />
            <p className="text-sm text-white/65 mt-4 leading-relaxed">
              Student Life. Smarter Bites. Better Prices. Built for college campuses across India with collective Campus Crave pricing and budget intelligence.
            </p>
            <p className="text-xs text-[#FF8A54] font-semibold mt-4">
              {backendMode === 'MONGODB_LIVE'
                ? 'Connected to MongoDB Atlas & Express SSE Realtime'
                : 'Persistent Local Demo Mode · Seeded Indian campus & INR pricing data'}
            </p>
          </div>
          <div>
            <h4 className="text-sm font-bold text-white mb-4">Student Ecosystem</h4>
            <ul className="space-y-2.5 text-sm">
              <li><button onClick={() => navigate('/discover')} className="hover:text-white cursor-pointer">Food Discovery</button></li>
              <li><button onClick={() => navigate('/campus-crave')} className="hover:text-white cursor-pointer">Campus Crave</button></li>
              <li><button onClick={() => navigate('/ai-assistant')} className="hover:text-white cursor-pointer">AI Food Buddy</button></li>
              <li><button onClick={() => navigate('/student-pass')} className="hover:text-white cursor-pointer">Student Pass</button></li>
              <li><button onClick={() => navigate('/budget')} className="hover:text-white cursor-pointer">Smart Student Budget</button></li>
            </ul>
          </div>
          <div>
            <h4 className="text-sm font-bold text-white mb-4">Account &amp; Portals</h4>
            <ul className="space-y-2.5 text-sm">
              {!isAuthenticated ? (
                <>
                  <li><button onClick={() => navigate('/login')} className="hover:text-white cursor-pointer">Sign In</button></li>
                  <li><button onClick={() => navigate('/register/student')} className="hover:text-white cursor-pointer">Student Registration</button></li>
                  <li><button onClick={() => navigate('/register/partner')} className="hover:text-white cursor-pointer">Partner Registration</button></li>
                </>
              ) : (
                <>
                  <li><button onClick={() => navigate(roleDashboardPath)} className="hover:text-white cursor-pointer">My Role Dashboard</button></li>
                  <li><button onClick={() => navigate('/notifications')} className="hover:text-white cursor-pointer">Notifications</button></li>
                  <li><button onClick={() => navigate('/settings')} className="hover:text-white cursor-pointer">Settings &amp; MCP Status</button></li>
                  <li><button onClick={() => navigate('/support')} className="hover:text-white cursor-pointer">Support &amp; Disclosures</button></li>
                  <li><button onClick={() => void logout()} className="text-[#FF8A54] hover:text-white cursor-pointer">Sign Out</button></li>
                </>
              )}
            </ul>
          </div>
          <div>
            <h4 className="text-sm font-bold text-white mb-4">Platform Role Links</h4>
            <ul className="space-y-2.5 text-sm">
              {!isAuthenticated ? (
                <li className="text-white/55 text-xs leading-relaxed">
                  Role-specific dashboards unlock automatically after sign-in.
                </li>
              ) : currentUser.role === 'STUDENT' ? (
                <>
                  <li><button onClick={() => navigate('/community')} className="hover:text-white cursor-pointer">Campus Food Community</button></li>
                  <li><button onClick={() => navigate('/campuses')} className="hover:text-white cursor-pointer">Campus Hubs</button></li>
                  <li><button onClick={() => navigate('/orders')} className="hover:text-white cursor-pointer">My Orders</button></li>
                  <li><button onClick={() => navigate('/restaurant/onboarding')} className="hover:text-white cursor-pointer">Register Kitchen Partner</button></li>
                </>
              ) : currentUser.role === 'RESTAURANT_PARTNER' ? (
                <>
                  <li><button onClick={() => navigate('/restaurant/dashboard')} className="hover:text-white cursor-pointer">Kitchen Dashboard</button></li>
                  <li><button onClick={() => navigate('/restaurant/campus-demand')} className="hover:text-white cursor-pointer">Campus Demand</button></li>
                  <li><button onClick={() => navigate('/restaurant/menu')} className="hover:text-white cursor-pointer">Menu Management</button></li>
                  <li><button onClick={() => navigate('/restaurant/orders')} className="hover:text-white cursor-pointer">Kitchen Orders</button></li>
                </>
              ) : currentUser.role === 'CAMPUS_ADMIN' ? (
                <>
                  <li><button onClick={() => navigate('/campus-admin')} className="hover:text-white cursor-pointer">Campus Admin Console</button></li>
                  <li><button onClick={() => navigate('/campus-crave')} className="hover:text-white cursor-pointer">Monitor Campus Crave</button></li>
                  <li><button onClick={() => navigate('/community')} className="hover:text-white cursor-pointer">Moderate Community</button></li>
                </>
              ) : (
                <>
                  <li><button onClick={() => navigate('/admin')} className="hover:text-white cursor-pointer">Platform Admin Operations</button></li>
                  <li><button onClick={() => navigate('/campuses')} className="hover:text-white cursor-pointer">Manage Campuses</button></li>
                </>
              )}
            </ul>
          </div>
        </div>
        <div className="max-w-[1220px] mx-auto mt-10 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-white/45">
          <span>
            Swiggy Student · {ecosystem.campuses.length} Campuses · {ecosystem.restaurants.length} Partner Kitchens · {ecosystem.menuItems.length} Dishes
          </span>
          <span>
            Simulated Student Verification &amp; Payments Disclosure · Built with React, Express, MongoDB &amp; Gemini
          </span>
        </div>
      </footer>

      {/* Mobile Bottom Navigation (56px compact bar, <=15% viewport height) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 h-14 bg-white border-t border-black/10 grid grid-cols-5">
        {mobileTabs.map((tab) => {
          const Icon = tab.icon;
          const active =
            currentPath === tab.path ||
            (tab.path === '/orders' && currentPath.startsWith('/orders/'));
          return (
            <button
              key={tab.path}
              onClick={() => navigate(tab.path)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${active ? 'text-[#FC4C02]' : 'text-[#686868]'
                }`}
            >
              <Icon size={18} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Demo Login Modal accessible from navbar, hero & mobile menu */}
      <DemoLoginModal />

      {/* Toast Stack */}
      <div className="fixed bottom-16 md:bottom-6 right-4 z-50 flex flex-col gap-2 max-w-sm">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`px-4 py-3 rounded-2xl shadow-lg text-sm font-semibold flex items-center gap-2 border ${t.tone === 'error'
              ? 'bg-red-600 text-white border-red-700'
              : t.tone === 'info'
                ? 'bg-[#242424] text-white border-black/10'
                : 'bg-[#16A36A] text-white border-emerald-700'
              }`}
          >
            <Sparkles size={15} className="shrink-0" />
            <span>{t.title}</span>
          </div>
        ))}
      </div>
    </div>
  );
};
