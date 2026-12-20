# Swiggy Student — QA Automation & Verification Report

**Project Path:** `C:\Users\TUF\Downloads\swiggy-student`  
**Testing Reference:** Microsoft Playwright (`@playwright/test` v1.59+ / Playwright CLI v1.66.0 Chromium)  
**Test Execution Environment:** Windows (`node v24.21.0`, local Express + Vite dev server on `http://localhost:3000`, Persistent Local Demo Mode)

---

## 1. Project Analysis

### Technology Stack
- **Frontend:** React 19, TypeScript, Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react`, `recharts`, `motion`. Routing via custom History API router in `src/context/AppContext.tsx` and `src/App.tsx`.
- **Backend & Serverless APIs:**
  - Local dev/preview Express server (`server.ts`) hosting Vite middleware (`NODE_ENV !== 'production'`) or static `dist/` + SPA fallback (`NODE_ENV === 'production'`), plus in-memory `store` synced via `GET /api/ecosystem`, `PUT /api/ecosystem`, `POST /api/ecosystem/reset`.
  - Vercel serverless handlers in `api/health.ts`, `api/ai/chat.ts`, `api/mcp/status.ts`, `api/mcp/call.ts`.
  - Server-side AI engine (`src/server/aiService.ts`) using `@google/genai` grounded in live DB/seeded menu items with deterministic rule-based fallback (`ruleBasedMenuSearch`, `buildRuleBasedWeekPlan`).
  - Swiggy MCP client (`src/server/swiggyMcpService.ts`) supporting `https://mcp.swiggy.com/food` and `https://mcp.swiggy.com/dineout` via OAuth 2.1 PKCE (returns `503` when unconfigured).
- **Database & Auth:** Supabase client & normalized sync (`src/lib/supabase.ts`), PostgreSQL schema (`supabase/schema.sql` with 17 tables, role-based RLS policies, Realtime publication, Storage bucket `swiggy-student-media`, and atomic RPCs `join_craving_atomic`, `confirm_food_drop_atomic`, `expire_food_drop_atomic`). Falls back automatically to Persistent Local Demo Mode (`localStorage` + Express store) when Supabase env vars are omitted.
- **7 Core Modules:** Food Discovery, AI Food Assistant, Campus Crave (demand pools + Food Drops + simulated escrow), Student Pass, Campus Community, Smart Student Budget, and Restaurant Partner Portal (+ Campus Admin & Platform Admin consoles).

---

## 2. Detected Errors & Root Causes

### Critical Bugs
1. **Multi-Kitchen Cart Coupon Bypass & Misallocation (`src/context/AppContext.tsx`, `src/pages/FoodDiscoveryPages.tsx`)**
   - **Symptom:** Combining ₹120 from an eligible kitchen (`rest-nizam-biryani`) and ₹40 from an ineligible kitchen (`rest-udupi-tiffin`) allowed `CAMPUS30` (min ₹129, Nizam-eligible) to apply ₹30 off, and split that discount proportionally onto the ineligible restaurant's order. Conversely, adding an ineligible item first blocked valid coupons for eligible items.
   - **Root Cause:** `validateCoupon` only checked `firstRestId` against the combined cart `subtotal`, and `placeOrder` distributed `totalDiscount` across all restaurants in `byRest` regardless of `eligibleRestaurantIds`.
2. **Unavailable Dishes Could Be Added to Cart (`src/pages/FoodDiscoveryPages.tsx`)**
   - **Symptom:** When a restaurant partner paused a dish (`isAvailable: false`), `DiscoverPage` and `RestaurantDetailPage` hid the Add button, but `FoodDetailPage` (`/food/:itemId`) kept `Add to Cart` enabled, allowing orders of unavailable items.
   - **Root Cause:** `FoodDetailPage` did not check `item.isAvailable` on the `Add to Cart` button, and `placeOrder` did not filter out unavailable items.
3. **Cross-Restaurant Partner Mutation & Stale Kitchen Profile State (`src/pages/PartnerAndAdminPages.tsx`)**
   - **Symptom:** A `RESTAURANT_PARTNER` account (`rest-partner-1`) could pick another restaurant (e.g., `rest-udupi-tiffin`) from the dropdown and edit its menu/orders/profile; additionally, switching restaurants left the previous kitchen's `profileTagline`, `profileBadge`, and `profilePickup` in the form inputs.
   - **Root Cause:** `canManagePartner` checked only `currentUser.role === 'RESTAURANT_PARTNER'` without comparing `currentUser.restaurantId === partnerRestaurant.id`, and `useState` values for profile fields and `selectedRestId` were never synced via `useEffect`.
4. **Local Demo Login Ignored Passwords (`src/context/AppContext.tsx`)**
   - **Symptom:** Newly registered local users could sign in with any wrong password, and even 1-character passwords were accepted.
   - **Root Cause:** `signInWithEmail` matched solely by email in Local Demo Mode without storing or checking credentials for newly registered local accounts.

### Minor Bugs
5. **Unhandled Clipboard Promise Rejections on Student Pass & Home (`src/pages/BudgetAndPassPages.tsx`, `src/pages/HomePage.tsx`)**
   - **Symptom:** Clicking `Copy` or `Refer (+100 pts)` threw `Uncaught (in promise) DOMException: Failed to execute 'writeText' on 'Clipboard': Write permission denied.` in restricted/headless contexts.
   - **Root Cause:** `navigator.clipboard?.writeText(...)` was called without `.catch(() => {})`.
6. **Header Notification Bell Showed Other Users' & Campuses' Unread Alerts (`src/components/LayoutShell.tsx`)**
   - **Symptom:** Switching to Anna University showed `"You're all caught up!"` on `/notifications`, yet the header Bell badge still displayed a green unread indicator and IIT Madras alerts.
   - **Root Cause:** `LayoutShell` computed `unreadCount` and dropdown items from `ecosystem.notifications` unfiltered, unlike `NotificationsPage`.
7. **Food Detail Quantity Persisted Across Dish Navigation (`src/App.tsx`, `src/pages/FoodDiscoveryPages.tsx`)**
   - **Symptom:** Increasing quantity to `3` on `/food/item-1` and clicking another dish in "More from..." (`/food/item-2`) kept quantity at `3` (`₹270` instead of `₹90`).
   - **Root Cause:** `<FoodDetailPage>` had no `key={itemId}` and no `useEffect` resetting `qty` on `itemId` change.
8. **Silent Fallback on Unknown Restaurant / Dish / Order IDs (`src/pages/FoodDiscoveryPages.tsx`)**
   - **Symptom:** Visiting `/restaurants/does-not-exist` or `/food/does-not-exist` silently rendered the first seeded item instead of a 404/not-found message.
   - **Root Cause:** `find(...) || ecosystem.restaurants[0]` / `menuItems[0]` masked missing records.
9. **Demo Switcher Controls Not Gated by `isDemoModeEnabled` (`src/components/LayoutShell.tsx`, `src/pages/AuthPages.tsx`, `src/pages/PartnerAndAdminPages.tsx`, `src/pages/CampusCravePage.tsx`)**
   - **Symptom:** Mobile drawer, `ProfilePage`, `PlatformAdminPage`, and `CampusCravePage` rendered demo switcher controls even if `VITE_ENABLE_DEMO_SWITCHER="false"` in production.
10. **Gemini Config Check Missed `.env.example` Placeholder (`src/server/aiService.ts`)**
    - **Symptom:** Copying `.env.example` (`GEMINI_API_KEY="YOUR_GEMINI_API_KEY"`) caused `isGeminiConfigured()` to return `true` and make failing API requests on every AI chat call.
11. **Time-Window Matching Dead Code & Short Timestamp ID Collisions (`src/context/AppContext.tsx`)**
    - **Symptom:** `findCompatibleCravings` had `|| true` making `timeClose` always true; `Date.now().toString().slice(-4/-5)` could collide when multiple items/orders were created within the same millisecond.
12. **Stale Campus/User Form State Across Context Switches (`OnboardingPage`, `SmartBudgetPage`, `SettingsPage`, `CartAndCheckoutPage`, `CommunityPage`, `RestaurantPortalPage`)**
    - **Symptom:** Switching `currentUser` or `selectedCampusId` left initial `useState` values pointing to the previous user or campus.

---

## 3. Steps to Reproduce Key Detected Errors

1. **Multi-Kitchen Coupon Bug:** Add `Chicken Biryani` (₹120, Nizam Biryani) + `Idli` (₹40, Udupi Tiffin) to `/cart` -> apply `CAMPUS30` -> previously applied ₹30 off even though eligible Nizam subtotal was ₹120 (< ₹129).
2. **Unavailable Item Add-to-Cart:** As Restaurant Partner on `/restaurant/menu`, toggle `Chicken Biryani` to `Paused` -> visit `/food/item-1` -> previously `Add to Cart` remained enabled.
3. **Kitchen Profile Stale State:** Visit `/restaurant/dashboard` -> switch dropdown from `Nizam Campus Biryani House` to `Udupi Hostel Tiffin Express` -> Student Offer Badge input previously remained `"₹30 OFF with Student Pass"`.
4. **FoodDetailPage Quantity Carryover:** Visit `/food/item-1` -> click `+` twice (qty = 3) -> click `Veg Biryani` under "More from..." -> previously showed qty `3` (`₹270`).
5. **Header Notification Scope Mismatch:** Visit `/campuses` -> switch to `Anna University` -> visit `/notifications` (`"You're all caught up!"`) -> header bell previously still showed green unread dot.
6. **Clipboard Unhandled Rejection:** Open `/student-pass` in Chromium with default denied clipboard write permission -> click `Copy` or `Refer (+100 pts)` -> `pageerror` captured `Write permission denied`.

---

## 4. Fixes Applied

- `src/components/LayoutShell.tsx`: Scoped `unreadCount` and alert dropdown to `currentUser.id` and `selectedCampusId`; gated mobile drawer demo switcher with `isDemoModeEnabled`.
- `src/App.tsx`: Added `key={restId}` and `key={itemId}` on detail route components.
- `src/pages/FoodDiscoveryPages.tsx`: Added proper Not-Found states for invalid restaurant/food/order IDs; reset `qty` on `itemId` change; disabled `Add to Cart` when `!item.isAvailable`; passed `cart` into `validateCoupon` and synced cart address on campus change.
- `src/context/AppContext.tsx`: Updated `validateCoupon` & `placeOrder` to scope eligibility, minimum spend, and discount allocation strictly to eligible restaurants; added `createUniqueId` to prevent ID collisions; added password length + local credential verification for newly registered local users; fixed `findCompatibleCravings` `timeClose` condition; filtered unavailable items in `placeOrder`.
- `src/pages/HomePage.tsx` & `src/pages/BudgetAndPassPages.tsx`: Added `.catch(() => {})` around `navigator.clipboard?.writeText(...)` and synced budget inputs on user switch.
- `src/pages/PartnerAndAdminPages.tsx`: Synced `selectedRestId`, `pickupPoint`, and kitchen profile inputs via `useEffect`; restricted `RESTAURANT_PARTNER` mutations to their own `restaurantId`; gated `PlatformAdminPage` demo buttons with `isDemoModeEnabled`.
- `src/pages/AuthPages.tsx`, `src/pages/CampusCravePage.tsx`, `src/pages/CommunityPage.tsx`, `src/pages/EssentialPages.tsx`: Gated remaining demo switchers with `isDemoModeEnabled` and synced form states on user/campus changes.
- `src/server/aiService.ts`: Excluded `'YOUR_GEMINI_API_KEY'` in `isGeminiConfigured()`.

---

## 5. Verification & Test Results

- `npm run lint` (`tsc --noEmit`): **Passed (0 errors)**
- `npm run build` (`vite build`): **Passed (built in 813ms)**
- `npx playwright test` (24 E2E & API tests across 6 spec files):
  - **Initial Baseline Run:** 12 passed, 11 failed (6 real app bugs + 5 test selector/setup issues; failure screenshots preserved in `qa-failure-screenshots/`).
  - **Post-Fix Final Run:** **24 passed, 0 failed (44.8s)**.

### Test Suite Coverage
- `tests/01-api-and-health.spec.ts` (4 tests): `/api/health`, `/api/ecosystem` GET/PUT/reset, `/api/ai/chat` grounding & 7-day meal plan, `/api/mcp/status` & `/api/mcp/call`.
- `tests/02-navigation-and-ui.spec.ts` (3 tests): All 33 routes visited with 0 `pageerror`, 0 `console.error`, 0 broken images; HomePage interactive controls; mobile 390px overflow & drawer navigation.
- `tests/03-auth-and-onboarding.spec.ts` (3 tests): Demo switcher, signup + onboarding + persistence + wrong-password check, forgot/reset password, scoped notification badge.
- `tests/04-food-discovery-cart-orders.spec.ts` (6 tests): Filters/sort/veg toggle, `FoodDetailPage` qty reset, unavailable item disabled, checkout + coupon + cancel + reorder, multi-kitchen coupon scoping, 404/not-found routes.
- `tests/05-campus-crave-and-budget.spec.ts` (4 tests): Craving post/join & Food Drop threshold activation, expiry refund + Smart Budget exclusion, budget limit/canteen expense CRUD, Student Pass copy/redeem/refer without console errors.
- `tests/06-ai-community-partner-admin.spec.ts` (4 tests): AI 7-day plan + add-day-to-cart, Community post/poll CRUD, Partner kitchen sync + ownership guard + Menu CRUD + coupon creation, Campus Admin + Platform Admin + Support Ticket workflows.

---

## 6. Artifacts & Reports
- Playwright HTML Report: `playwright-report/index.html`
- Playwright JSON Results: `test-results/results.json`
- Preserved Pre-Fix Failure Screenshots: `qa-failure-screenshots/`

---

## 7. Missing Features & Security / Production Gaps
1. **Server-Side Authentication & Authorization on `/api/ecosystem`:** `PUT /api/ecosystem` and `POST /api/ecosystem/reset` are unauthenticated and accept arbitrary client state in Express mode.
2. **Server-Side Persistence:** Express `store` in `server.ts` is in-memory only (resets on server restart unless Supabase is connected).
3. **Client-Side Local Password Hashing:** Local demo credential storage uses plaintext in `localStorage` (acceptable only for local demo, not production).
4. **Pagination & Virtualization:** Catalogs, orders, notifications, and admin user tables render all items at once.
5. **Real Payment Gateway & Email/ID Verification:** Intentionally simulated (`UPI_DEMO`, `SIMULATED_VERIFIED`), requiring Razorpay/Cashfree + `.edu`/college SSO for production launch.
6. **Code Splitting:** Vite build reports a `997.65 kB` JS bundle (> 500 kB warning) due to bundling `recharts`, `motion`, and all role portals in one chunk.

---

## 8. Recommended Future Improvements
1. **Route-Level Code Splitting (`React.lazy` + `Suspense`):** Lazy-load Partner, Campus Admin, Platform Admin, and Recharts-heavy Budget pages to cut initial bundle size below 500 kB.
2. **Express API Auth & Validation Middleware:** Protect `/api/ecosystem` mutations with session tokens/role checks and Zod schema validation, and optionally persist local demo state to a JSON/SQLite file on disk.
3. **Rate Limiting on `/api/ai/chat` & `/api/mcp/call`:** Prevent Gemini/MCP quota exhaustion in production.
4. **Automated Accessibility & Visual Regression Testing:** Add `@axe-core/playwright` checks and Playwright visual snapshots in CI.
5. **Real-Time Order & Drop Countdown Notifications:** Add browser Push/WebSocket alerts and a restaurant order sound/alert chime for incoming campus orders.
