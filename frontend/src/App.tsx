import React, { useEffect } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { LayoutShell } from './components/LayoutShell.tsx';
import { AppProvider, getRoleDashboardPath, useApp } from './context/AppContext.tsx';
import { AiAssistantPage } from './pages/AiAssistantPage.tsx';
import { LoginPage, OnboardingPage, ProfilePage, StudentDashboardPage } from './pages/AuthPages.tsx';
import { SmartBudgetPage, StudentPassPage } from './pages/BudgetAndPassPages.tsx';
import { CampusCravePage } from './pages/CampusCravePage.tsx';
import { CommunityPage } from './pages/CommunityPage.tsx';
import {
  CampusSelectionPage,
  NotificationsPage,
  RestaurantOnboardingPage,
  SettingsPage,
  SupportPage,
} from './pages/EssentialPages.tsx';
import {
  CartAndCheckoutPage,
  DiscoverPage,
  FoodDetailPage,
  OrdersPage,
  RestaurantDetailPage,
} from './pages/FoodDiscoveryPages.tsx';
import { HomePage } from './pages/HomePage.tsx';
import {
  CampusAdminPage,
  PlatformAdminPage,
  RestaurantPortalPage,
} from './pages/PartnerAndAdminPages.tsx';
import type { UserRole } from './types/swiggy.ts';

const ProtectedRoute: React.FC<{
  allowedRoles?: UserRole[];
  children: React.ReactNode;
}> = ({ allowedRoles, children }) => {
  const {
    currentPath,
    currentUser,
    isAuthenticated,
    authReady,
    setPendingRedirectPath,
    navigate,
  } = useApp();

  useEffect(() => {
    if (authReady && !isAuthenticated) {
      setPendingRedirectPath(currentPath);
    }
  }, [authReady, currentPath, isAuthenticated, setPendingRedirectPath]);

  if (!authReady) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center" aria-label="Checking session">
        <div className="w-8 h-8 rounded-full border-3 border-[#FC4C02] border-t-transparent animate-spin" />
      </div>
    );
  }

  // Logged-out users see the landing page behind the dark overlay + right-side Auth Drawer
  if (!isAuthenticated) {
    return (
      <>
        <HomePage />
        <LoginPage
          key={`auth-gate-${currentPath}`}
          notice="Sign in or create an account to unlock your campus workspace."
        />
      </>
    );
  }

  // Strict role-based isolation: never expose dashboards or modules to unauthorized roles
  if (allowedRoles && !allowedRoles.includes(currentUser.role)) {
    return (
      <div className="max-w-[560px] mx-auto px-4 py-14">
        <div className="bg-white rounded-[26px] p-8 border border-black/8 shadow-sm text-center space-y-4">
          <p className="text-xs font-bold uppercase tracking-wider text-red-600">Role Access Restricted</p>
          <h1 className="font-display text-2xl font-extrabold text-[#242424]">
            Restricted to {allowedRoles.map((r) => r.replace(/_/g, ' ')).join(' / ')}
          </h1>
          <p className="text-sm text-[#686868]">
            You are signed in as <strong>{currentUser.role.replace(/_/g, ' ')}</strong>. Private dashboards are isolated per role.
          </p>
          <button
            onClick={() => navigate(getRoleDashboardPath(currentUser))}
            className="px-6 py-3 rounded-xl bg-[#FC4C02] hover:bg-[#E9440A] text-white text-sm font-bold cursor-pointer"
          >
            Go to My Dashboard →
          </button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

function RouteView() {
  const { currentPath } = useApp();
  const path = currentPath.split('?')[0].replace(/\/+$/, '') || '/';

  // Public landing page & auth drawer routes (render landing page behind dark overlay + white drawer)
  if (path === '/') return <HomePage />;
  if (path === '/login') {
    return (
      <>
        <HomePage />
        <LoginPage key="login" />
      </>
    );
  }
  if (path === '/signup') {
    return (
      <>
        <HomePage />
        <LoginPage key="signup" isSignup />
      </>
    );
  }
  if (path === '/register/student') {
    return (
      <>
        <HomePage />
        <LoginPage key="reg-student" isSignup defaultRole="STUDENT" />
      </>
    );
  }
  if (path === '/register/partner') {
    return (
      <>
        <HomePage />
        <LoginPage key="reg-partner" isSignup defaultRole="RESTAURANT_PARTNER" />
      </>
    );
  }
  if (path === '/reset-password') {
    return (
      <>
        <HomePage />
        <LoginPage key="reset-pw" initialMode="reset" />
      </>
    );
  }

  // Protected Student routes
  if (path === '/onboarding') {
    return (
      <ProtectedRoute allowedRoles={['STUDENT']}>
        <OnboardingPage />
      </ProtectedRoute>
    );
  }
  if (path === '/home') {
    return (
      <ProtectedRoute allowedRoles={['STUDENT']}>
        <StudentDashboardPage />
      </ProtectedRoute>
    );
  }
  if (path === '/discover') {
    return (
      <ProtectedRoute allowedRoles={['STUDENT']}>
        <DiscoverPage />
      </ProtectedRoute>
    );
  }
  if (path === '/restaurants') {
    return (
      <ProtectedRoute allowedRoles={['STUDENT']}>
        <DiscoverPage restaurantsOnly />
      </ProtectedRoute>
    );
  }
  if (path.startsWith('/restaurants/')) {
    const restId = path.replace('/restaurants/', '');
    return (
      <ProtectedRoute allowedRoles={['STUDENT']}>
        <RestaurantDetailPage key={restId} restaurantId={restId} />
      </ProtectedRoute>
    );
  }
  if (path.startsWith('/food/')) {
    const itemId = path.replace('/food/', '');
    return (
      <ProtectedRoute allowedRoles={['STUDENT']}>
        <FoodDetailPage key={itemId} itemId={itemId} />
      </ProtectedRoute>
    );
  }
  if (path === '/cart') {
    return (
      <ProtectedRoute allowedRoles={['STUDENT']}>
        <CartAndCheckoutPage />
      </ProtectedRoute>
    );
  }
  if (path === '/checkout') {
    return (
      <ProtectedRoute allowedRoles={['STUDENT']}>
        <CartAndCheckoutPage isCheckout />
      </ProtectedRoute>
    );
  }
  if (path === '/orders') {
    return (
      <ProtectedRoute allowedRoles={['STUDENT']}>
        <OrdersPage />
      </ProtectedRoute>
    );
  }
  if (path.startsWith('/orders/')) {
    const orderId = path.replace('/orders/', '');
    return (
      <ProtectedRoute allowedRoles={['STUDENT']}>
        <OrdersPage key={orderId} orderId={orderId} />
      </ProtectedRoute>
    );
  }
  if (path === '/ai-assistant') {
    return (
      <ProtectedRoute allowedRoles={['STUDENT']}>
        <AiAssistantPage />
      </ProtectedRoute>
    );
  }
  if (path === '/student-pass') {
    return (
      <ProtectedRoute allowedRoles={['STUDENT']}>
        <StudentPassPage />
      </ProtectedRoute>
    );
  }
  if (path === '/budget') {
    return (
      <ProtectedRoute allowedRoles={['STUDENT']}>
        <SmartBudgetPage />
      </ProtectedRoute>
    );
  }

  // Protected Student + Campus Admin shared community/craving moderation routes
  if (path === '/campus-crave') {
    return (
      <ProtectedRoute allowedRoles={['STUDENT', 'CAMPUS_ADMIN']}>
        <CampusCravePage />
      </ProtectedRoute>
    );
  }
  if (path.startsWith('/campus-crave/')) {
    return (
      <ProtectedRoute allowedRoles={['STUDENT', 'CAMPUS_ADMIN']}>
        <CampusCravePage dropId={path.replace('/campus-crave/', '')} />
      </ProtectedRoute>
    );
  }
  if (path.startsWith('/cravings/')) {
    return (
      <ProtectedRoute allowedRoles={['STUDENT', 'CAMPUS_ADMIN']}>
        <CampusCravePage cravingId={path.replace('/cravings/', '')} />
      </ProtectedRoute>
    );
  }
  if (path === '/community') {
    return (
      <ProtectedRoute allowedRoles={['STUDENT', 'CAMPUS_ADMIN']}>
        <CommunityPage />
      </ProtectedRoute>
    );
  }

  // Protected General Authenticated Routes
  if (path === '/campuses') {
    return (
      <ProtectedRoute allowedRoles={['STUDENT', 'CAMPUS_ADMIN', 'PLATFORM_ADMIN']}>
        <CampusSelectionPage />
      </ProtectedRoute>
    );
  }
  if (path === '/notifications') {
    return (
      <ProtectedRoute>
        <NotificationsPage />
      </ProtectedRoute>
    );
  }
  if (path === '/profile') {
    return (
      <ProtectedRoute>
        <ProfilePage />
      </ProtectedRoute>
    );
  }
  if (path === '/settings') {
    return (
      <ProtectedRoute>
        <SettingsPage />
      </ProtectedRoute>
    );
  }
  if (path === '/support') {
    return (
      <ProtectedRoute>
        <SupportPage />
      </ProtectedRoute>
    );
  }

  // Protected Restaurant Partner Routes
  if (path === '/restaurant/onboarding') {
    return (
      <ProtectedRoute allowedRoles={['STUDENT', 'RESTAURANT_PARTNER']}>
        <RestaurantOnboardingPage />
      </ProtectedRoute>
    );
  }
  if (path === '/restaurant/dashboard') {
    return (
      <ProtectedRoute allowedRoles={['RESTAURANT_PARTNER']}>
        <RestaurantPortalPage section="overview" />
      </ProtectedRoute>
    );
  }
  if (path === '/restaurant/menu') {
    return (
      <ProtectedRoute allowedRoles={['RESTAURANT_PARTNER']}>
        <RestaurantPortalPage section="menu" />
      </ProtectedRoute>
    );
  }
  if (path === '/restaurant/orders') {
    return (
      <ProtectedRoute allowedRoles={['RESTAURANT_PARTNER']}>
        <RestaurantPortalPage section="orders" />
      </ProtectedRoute>
    );
  }
  if (path === '/restaurant/reviews') {
    return (
      <ProtectedRoute allowedRoles={['RESTAURANT_PARTNER']}>
        <RestaurantPortalPage section="reviews" />
      </ProtectedRoute>
    );
  }
  if (path === '/restaurant/campus-demand') {
    return (
      <ProtectedRoute allowedRoles={['RESTAURANT_PARTNER']}>
        <RestaurantPortalPage section="demand" />
      </ProtectedRoute>
    );
  }
  if (path === '/restaurant/create-drop') {
    return (
      <ProtectedRoute allowedRoles={['RESTAURANT_PARTNER']}>
        <RestaurantPortalPage section="create-drop" />
      </ProtectedRoute>
    );
  }
  if (path === '/restaurant/offers') {
    return (
      <ProtectedRoute allowedRoles={['RESTAURANT_PARTNER']}>
        <RestaurantPortalPage section="offers" />
      </ProtectedRoute>
    );
  }

  // Protected Admin Dashboards (Strict Single-Role Access)
  if (path === '/campus-admin') {
    return (
      <ProtectedRoute allowedRoles={['CAMPUS_ADMIN']}>
        <CampusAdminPage />
      </ProtectedRoute>
    );
  }
  if (path === '/admin') {
    return (
      <ProtectedRoute allowedRoles={['PLATFORM_ADMIN']}>
        <PlatformAdminPage />
      </ProtectedRoute>
    );
  }

  return <HomePage />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <LayoutShell>
          <RouteView />
        </LayoutShell>
      </AppProvider>
    </ErrorBoundary>
  );
}
