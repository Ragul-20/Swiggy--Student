import React, { useEffect, useMemo, useState } from 'react';
import { MotionConfig, motion } from 'motion/react';
import {
  SCROLL_EASE,
  ScrollReveal,
  StaggerCard,
  ZoomImageFrame,
} from '../components/ScrollReveal.tsx';
import {
  ArrowRight,
  Award,
  BarChart3,
  Bot,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  Flame,
  MapPin,
  Plus,
  Search,
  Sparkles,
  Star,
  Store,
  TicketPercent,
  TrendingDown,
  Users,
  Wallet,
} from 'lucide-react';
import { DishVisual } from '../components/DishVisual.tsx';
import { useApp } from '../context/AppContext.tsx';

const IMG_HERO = '/src/assets/images/hero_indian_feast_1796737861655.jpg';
const IMG_DISCOVERY = '/src/assets/images/card_food_discovery_1796737861691.jpg';
const IMG_CRAVE = '/src/assets/images/card_campus_crave_1796737861864.jpg';
const IMG_PASS = '/src/assets/images/card_student_pass_1796737861172.jpg';
const IMG_BIRYANI = '/src/assets/images/dish_biryani_special_1796737862068.jpg';
const IMG_SNACKS = '/src/assets/images/dish_street_snacks_1796737864801.jpg';

function formatCountdown(expiresAtIso: string, nowMs: number) {
  const diff = Math.max(0, new Date(expiresAtIso).getTime() - nowMs);
  const hrs = Math.floor(diff / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  const secs = Math.floor((diff % 60000) / 1000);
  return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

export const HomePage: React.FC = () => {
  const {
    ecosystem,
    backendMode,
    currentUser,
    isAuthenticated,
    isDemoModeEnabled,
    openDemoModal,
    selectedCampusId,
    setSelectedCampusId,
    selectedCampus,
    searchQuery,
    setSearchQuery,
    navigate,
    addToCart,
    joinCraving,
    joinGroupPost,
    voteOnPoll,
    setPendingCouponCode,
    pushToast,
  } = useApp();

  const [priceTab, setPriceTab] = useState<'under99' | 'under149'>('under99');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const requireAuthAction = (fn: () => void) => {
    if (!isAuthenticated) {
      pushToast('Please sign in first to continue.', 'info');
      navigate('/login');
      return;
    }
    fn();
  };

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    navigate('/discover');
  };

  const campusRestaurants = useMemo(
    () =>
      ecosystem.restaurants.filter(
        (r) =>
          r.approved &&
          (r.servedCampusIds.includes(selectedCampusId) || r.campusId === selectedCampusId)
      ),
    [ecosystem.restaurants, selectedCampusId]
  );

  const campusRestaurantIds = useMemo(
    () => new Set(campusRestaurants.map((r) => r.id)),
    [campusRestaurants]
  );

  const budgetDishes = useMemo(
    () =>
      ecosystem.menuItems
        .filter(
          (item) =>
            item.isAvailable &&
            campusRestaurantIds.has(item.restaurantId) &&
            (priceTab === 'under99' ? item.price <= 99 : item.price > 99 && item.price <= 149)
        )
        .slice(0, 8),
    [ecosystem.menuItems, campusRestaurantIds, priceTab]
  );

  const campusCravings = ecosystem.cravings.filter((c) => c.campusId === selectedCampusId);
  const activeDrops = ecosystem.foodDrops.filter((d) => d.campusId === selectedCampusId);
  const campusPosts = ecosystem.communityPosts.filter((p) => p.campusId === selectedCampusId);
  const campusPolls = ecosystem.communityPolls.filter((p) => p.campusId === selectedCampusId);

  // Live Budget & Savings metrics
  const myOrders = useMemo(
    () => ecosystem.orders.filter((o) => o.userId === currentUser.id && o.status !== 'CANCELLED'),
    [ecosystem.orders, currentUser.id]
  );
  const manualSpent = useMemo(
    () =>
      (ecosystem.manualExpenses || [])
        .filter((e) => e.userId === currentUser.id)
        .reduce((s, e) => s + e.amount, 0),
    [ecosystem.manualExpenses, currentUser.id]
  );
  const weeklyBudget = currentUser.weeklyBudget || 700;
  const weeklySpent = myOrders.reduce((s, o) => s + o.totalAmount, 0) + manualSpent;
  const weeklyRemaining = Math.max(0, weeklyBudget - weeklySpent);
  const budgetPctUsed = Math.min(100, Math.round((weeklySpent / Math.max(1, weeklyBudget)) * 100));
  const totalSaved = myOrders.reduce((s, o) => s + o.discount, 0);

  // AI budget-matched picks
  const aiBudgetPicks = useMemo(
    () =>
      ecosystem.menuItems
        .filter(
          (m) =>
            m.isAvailable &&
            campusRestaurantIds.has(m.restaurantId) &&
            m.price <= Math.max(70, Math.min(weeklyRemaining || 120, 130)) &&
            (currentUser.dietaryPreference !== 'VEG' || m.isVeg)
        )
        .sort((a, b) => b.rating - a.rating || a.price - b.price)
        .slice(0, 2),
    [ecosystem.menuItems, campusRestaurantIds, weeklyRemaining, currentUser.dietaryPreference]
  );

  const categories = [
    { name: 'Biryani', img: IMG_BIRYANI },
    { name: 'Dosa & Idli', img: IMG_DISCOVERY },
    { name: 'Parotta & Meals', img: IMG_CRAVE },
    { name: 'Momos', img: IMG_SNACKS },
    { name: 'Burgers & Sandwiches', img: IMG_PASS },
    { name: 'Fried Rice & Noodles', img: IMG_HERO },
  ];

  const dataSourceLabel =
    backendMode === 'MONGODB_LIVE' ? 'MongoDB Live Data' : 'Demo Campus Data';

  const handleCopyCoupon = (code: string) => {
    try {
      void navigator.clipboard?.writeText(code)?.catch(() => {});
    } catch {
      // Ignore clipboard permission errors in restricted contexts
    }
    setCopiedCode(code);
    setPendingCouponCode(code);
    pushToast(`Copied & pre-selected ${code} for your next cart!`, 'success');
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const featureCards = [
    {
      kicker: 'DISCOVER',
      title: 'FOOD DISCOVERY',
      description: 'Restaurants, menus and affordable meals across your campus.',
      cta: 'Explore Food',
      path: '/discover',
      img: IMG_DISCOVERY,
      alt: 'Food Discovery platter',
      spanClass: '',
    },
    {
      kicker: 'CAMPUS EXCLUSIVE',
      title: 'CAMPUS CRAVE',
      description: 'Join campus cravings and unlock group batch deals.',
      cta: 'Explore Crave',
      path: '/campus-crave',
      img: IMG_CRAVE,
      alt: 'Friends sharing campus biryani deal',
      spanClass: '',
    },
    {
      kicker: 'STUDENT BENEFITS',
      title: 'STUDENT PASS',
      description: 'Exclusive student discounts, coupons and pass rewards.',
      cta: 'Explore Benefits',
      path: '/student-pass',
      img: IMG_PASS,
      alt: 'Student Pass burgers, cold coffee, and combos',
      spanClass: '',
    },
  ];

  return (
    <MotionConfig reducedMotion="user">
    <div>
      {/* HERO SECTION — Vibrant Swiggy orange hero with centered hierarchy & floating food framing */}
      <section className="relative bg-[#FC4C02] text-white overflow-hidden pt-12 pb-24 sm:pt-16 sm:pb-28 px-5 sm:px-8">
        {/* Subtle decorative depth rings (clean geometry, no noisy gradients) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[780px] h-[780px] rounded-full border border-white/10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[1040px] h-[1040px] rounded-full border border-white/5"
        />

        {/* Left & Right gently floating edge food imagery (shown only when >=1280px so central search bar never overlaps) */}
        <motion.div
          initial={{ opacity: 0, x: -28 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.65, ease: SCROLL_EASE }}
          className="hidden xl:block absolute left-0 top-12 w-44 h-64 2xl:w-56 2xl:h-72 rounded-r-[28px] overflow-hidden shadow-2xl opacity-95 pointer-events-none border-y-4 border-r-4 border-white/25 animate-float-slow"
        >
          <img
            src={IMG_DISCOVERY}
            alt="South Indian student breakfast and meal bowl"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </motion.div>
        <motion.div
          initial={{ opacity: 0, x: 28 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.65, ease: SCROLL_EASE }}
          className="hidden xl:block absolute right-0 top-12 w-44 h-64 2xl:w-56 2xl:h-72 rounded-l-[28px] overflow-hidden shadow-2xl opacity-95 pointer-events-none border-y-4 border-l-4 border-white/25 animate-float-delayed"
        >
          <img
            src={IMG_HERO}
            alt="Biryani, crispy dosa, and student wraps"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </motion.div>

        <div className="max-w-[780px] mx-auto text-center relative z-10">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: SCROLL_EASE }}
            className="text-xs sm:text-sm font-semibold tracking-wide text-white/95 mb-4 inline-flex items-center justify-center gap-2.5 flex-wrap px-3.5 py-1.5 rounded-full bg-white/12 border border-white/20"
          >
            <span>Made for India&apos;s college community · {selectedCampus.collegeName}</span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white text-[#FC4C02] text-[11px] font-extrabold">
              <Database size={11} /> {dataSourceLabel}
            </span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.68, delay: 0.08, ease: SCROLL_EASE }}
            className="font-display font-extrabold tracking-[-0.025em] leading-[1.06] mx-auto max-w-3xl text-balance"
            style={{ fontSize: 'clamp(2.35rem, 4.7vw, 3.85rem)' }}
          >
            Student life. Smarter bites. Better prices.
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.68, delay: 0.16, ease: SCROLL_EASE }}
            className="text-base sm:text-lg md:text-[19px] text-white/95 max-w-2xl mx-auto mt-5 leading-relaxed font-normal"
          >
            Discover affordable meals, unlock exclusive campus deals and make every food budget count.
          </motion.p>

          {/* Refined Search & Campus Bar */}
          <motion.form
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.72, delay: 0.24, ease: SCROLL_EASE }}
            onSubmit={handleHeroSearch}
            className="mt-9 bg-white/15 backdrop-blur-md p-2 sm:p-2.5 rounded-[24px] w-full max-w-[780px] mx-auto border border-white/25 shadow-[0_18px_40px_-14px_rgba(0,0,0,0.22)]"
          >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
              {/* Dynamic Campus Selector */}
              <div className="md:col-span-5 min-w-0 bg-white rounded-[16px] px-4 py-3.5 flex items-center gap-2.5 text-[#242424] shadow-xs border border-black/5 transition-shadow focus-within:shadow-md focus-within:ring-2 focus-within:ring-black/25">
                <MapPin size={18} className="text-[#FC4C02] shrink-0" />
                <select
                  aria-label="Enter your college or campus"
                  value={selectedCampusId}
                  onChange={(e) => setSelectedCampusId(e.target.value)}
                  className="w-full min-w-0 bg-white text-sm font-semibold text-[#242424] focus:outline-none cursor-pointer"
                >
                  {ecosystem.campuses.map((campus) => (
                    <option key={campus.id} value={campus.id} className="bg-white text-[#242424]">
                      {campus.collegeName} — {campus.campusName}
                    </option>
                  ))}
                </select>
              </div>

              {/* Search Input */}
              <div className="md:col-span-5 min-w-0 bg-white rounded-[16px] px-4 py-3.5 flex items-center gap-2.5 text-[#242424] shadow-xs border border-black/5 transition-shadow focus-within:shadow-md focus-within:ring-2 focus-within:ring-black/25">
                <Search size={18} className="text-[#686868] shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search restaurants, dishes or campus deals"
                  className="w-full min-w-0 bg-transparent text-sm font-medium text-[#242424] placeholder:text-[#686868] focus:outline-none"
                />
              </div>

              {/* Prominent CTA */}
              <div className="md:col-span-2">
                <button
                  type="submit"
                  className="w-full h-full min-h-[50px] bg-[#242424] hover:bg-black active:scale-[0.98] text-white font-bold text-sm rounded-[16px] px-4 transition-all duration-200 whitespace-nowrap shadow-xs cursor-pointer"
                >
                  Explore Food
                </button>
              </div>
            </div>
          </motion.form>

          {!isAuthenticated && isDemoModeEnabled && (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.32, ease: SCROLL_EASE }}
              className="mt-4 flex flex-wrap items-center justify-center gap-2.5 text-xs sm:text-sm text-white/95"
            >
              <span className="text-white/85">Want to explore all 4 role dashboards instantly?</span>
              <button
                type="button"
                onClick={openDemoModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/18 hover:bg-white text-white hover:text-[#FC4C02] font-bold border border-white/30 transition-all cursor-pointer"
              >
                Demo Login (Student · Partner · Admin) →
              </button>
            </motion.div>
          )}
        </div>
      </section>

      {/* THREE REDESIGNED FEATURE CARDS */}
      <section className="max-w-[1220px] mx-auto px-5 sm:px-8 -mt-12 relative z-20">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 lg:gap-6 items-stretch">
          {featureCards.map((card, idx) => (
            <motion.div
              key={card.title}
              initial={{ opacity: 0, y: 26, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.65, delay: 0.18 + idx * 0.12, ease: SCROLL_EASE }}
              onClick={() => navigate(card.path)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && navigate(card.path)}
              className={`group h-full bg-white rounded-[24px] p-6 sm:p-7 shadow-[0_8px_24px_-6px_rgba(0,0,0,0.08)] hover:shadow-[0_18px_36px_-10px_rgba(252,76,2,0.16)] border border-black/6 hover:border-[#FC4C02]/25 transition-all duration-300 hover:-translate-y-1.5 flex flex-col justify-between cursor-pointer ${card.spanClass}`}
            >
              <div>
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#FFF0E8] text-[11px] font-bold tracking-wider text-[#FC4C02] uppercase">
                  {card.kicker}
                </span>
                <h2 className="font-display text-[22px] sm:text-2xl font-extrabold text-[#242424] tracking-tight mt-3">
                  {card.title}
                </h2>
                <p className="text-sm text-[#686868] mt-1.5 leading-relaxed min-h-[2.75rem]">
                  {card.description}
                </p>
              </div>
              <ZoomImageFrame delay={0.22 + idx * 0.12} className="mt-5 relative rounded-[18px] overflow-hidden aspect-[16/10] bg-[#FFF0E8]">
                <img
                  src={card.img}
                  alt={card.alt}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 ease-out"
                />
              </ZoomImageFrame>
              <div className="mt-5 pt-4 border-t border-black/5 flex items-center justify-between">
                <span className="text-sm font-bold text-[#FC4C02] group-hover:text-[#E9440A] transition-colors">
                  {card.cta}
                </span>
                <span className="w-10 h-10 rounded-full bg-[#FC4C02] text-white flex items-center justify-center group-hover:bg-[#E9440A] group-hover:scale-105 transition-all duration-200 shadow-xs">
                  <ArrowRight
                    size={18}
                    className="transition-transform duration-200 group-hover:translate-x-0.5"
                  />
                </span>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* POPULAR FOOD CATEGORIES */}
      <ScrollReveal as="section" variant="fadeUp" className="max-w-[1220px] mx-auto px-5 sm:px-8 mt-16 sm:mt-20">
        <div className="flex items-end justify-between mb-6">
          <ScrollReveal variant="fadeUp">
            <h2 className="font-display text-2xl font-bold text-[#242424]">What&apos;s on your campus mind?</h2>
            <p className="text-sm text-[#686868] mt-1">
              Tap a category to filter student menus near {selectedCampus.collegeName} ({dataSourceLabel})
            </p>
          </ScrollReveal>
          <ScrollReveal variant="fadeUp" delay={0.14}>
            <button
              onClick={() => navigate('/discover')}
              className="text-sm font-bold text-[#FC4C02] hover:underline whitespace-nowrap cursor-pointer"
            >
              View all menus
            </button>
          </ScrollReveal>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-6 gap-4">
          {categories.map((cat, idx) => (
            <StaggerCard
              key={cat.name}
              index={idx}
              staggerSec={0.1}
              variant="popIn"
            >
              <button
                onClick={() => {
                  setSearchQuery(cat.name.split(' ')[0]);
                  navigate('/discover');
                }}
                className="w-full group bg-white rounded-[20px] p-3 text-center shadow-sm hover:shadow-md transition-all cursor-pointer border border-black/5"
              >
                <ZoomImageFrame delay={0.05 + idx * 0.08} className="aspect-square rounded-[14px] overflow-hidden mb-2.5 bg-[#FFF0E8]">
                  <img
                    src={cat.img}
                    alt={cat.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </ZoomImageFrame>
                <span className="text-xs sm:text-sm font-semibold text-[#242424] block truncate">
                  {cat.name}
                </span>
              </button>
            </StaggerCard>
          ))}
        </div>
      </ScrollReveal>

      {/* 1. TRENDING CAMPUS FOOD & AFFORDABLE MEALS */}
      <ScrollReveal as="section" variant="fadeUp" className="max-w-[1220px] mx-auto px-5 sm:px-8 mt-16 sm:mt-20">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <ScrollReveal variant="fadeUp">
            <p className="text-xs font-bold uppercase tracking-wider text-[#FC4C02]">
              Trending Near {selectedCampus.collegeName} · {dataSourceLabel}
            </p>
            <h2 className="font-display text-2xl font-bold text-[#242424] mt-0.5">
              Trending Campus Food &amp; Affordable Meals
            </h2>
            <p className="text-sm text-[#686868] mt-1">
              Curated hostel &amp; canteen favorites priced for everyday student budgets
            </p>
          </ScrollReveal>
          <ScrollReveal variant="fadeUp" delay={0.14} className="inline-flex items-center gap-1 p-1 bg-white rounded-xl border border-black/8 self-start">
            <button
              onClick={() => setPriceTab('under99')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                priceTab === 'under99'
                  ? 'bg-[#FC4C02] text-white'
                  : 'text-[#686868] hover:text-[#242424]'
              }`}
            >
              Affordable under ₹99
            </button>
            <button
              onClick={() => setPriceTab('under149')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                priceTab === 'under149'
                  ? 'bg-[#FC4C02] text-white'
                  : 'text-[#686868] hover:text-[#242424]'
              }`}
            >
              Best meals under ₹149
            </button>
          </ScrollReveal>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {budgetDishes.map((item, idx) => (
            <StaggerCard
              key={item.id}
              index={idx}
              staggerSec={0.1}
              variant="zoomIn"
              className="group bg-white rounded-[22px] overflow-hidden shadow-sm hover:shadow-md transition-all border border-black/5 flex flex-col justify-between"
            >
              <div
                onClick={() => navigate(`/food/${item.id}`)}
                className="cursor-pointer"
              >
                <div className="relative">
                  <DishVisual item={item} className="h-40 w-full" />
                  {item.studentTag && (
                    <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-[#242424]/85 text-white text-[10px] font-bold">
                      {item.studentTag}
                    </span>
                  )}
                </div>
                <div className="p-4">
                  <div className="flex items-center justify-between text-xs text-[#686868] mb-1">
                    <span className="font-semibold text-[#16A36A] flex items-center gap-1">
                      <span
                        className={`w-2.5 h-2.5 rounded-xs border inline-flex items-center justify-center ${
                          item.isVeg ? 'border-[#16A36A]' : 'border-[#DC2626]'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            item.isVeg ? 'bg-[#16A36A]' : 'bg-[#DC2626]'
                          }`}
                        />
                      </span>
                      {item.isVeg ? 'Veg' : 'Non-Veg'}
                    </span>
                    <span className="flex items-center gap-1 font-semibold text-[#242424] tabular-nums">
                      <Star size={12} className="fill-[#16A36A] text-[#16A36A]" />
                      {item.rating}
                    </span>
                  </div>
                  <h3 className="font-bold text-base text-[#242424] line-clamp-1">{item.name}</h3>
                  <p className="text-xs text-[#686868] mt-0.5 line-clamp-1">{item.restaurantName}</p>
                </div>
              </div>
              <div className="px-4 pb-4 flex items-center justify-between">
                <div className="flex items-baseline gap-2 tabular-nums">
                  <span className="text-base font-extrabold text-[#242424]">₹{item.price}</span>
                  <span className="text-xs text-[#686868] line-through">₹{item.originalPrice}</span>
                </div>
                <button
                  onClick={() => requireAuthAction(() => addToCart(item))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#FFF0E8] hover:bg-[#FC4C02] text-[#FC4C02] hover:text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  <Plus size={14} /> Add
                </button>
              </div>
            </StaggerCard>
          ))}
        </div>
      </ScrollReveal>

      {/* 2. LIVE CAMPUS CRAVE DEALS (Participant Counts, Progress & Live Countdowns) */}
      <ScrollReveal as="section" variant="fadeUp" className="max-w-[1220px] mx-auto px-5 sm:px-8 mt-16 sm:mt-20">
        <div className="bg-[#FFF0E8] rounded-[28px] p-6 sm:p-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-8">
            <ScrollReveal variant="fadeUp">
              <p className="text-xs font-bold uppercase tracking-wider text-[#FC4C02]">
                Flagship Innovation · Campus Crave ({selectedCampus.collegeName})
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#242424] mt-1">
                Live Campus Crave Deals &amp; Demand Pools
              </h2>
              <p className="text-sm text-[#686868] mt-1 max-w-2xl">
                When students want the same dish, Campus Crave pools demand and unlocks bulk restaurant drops once minimum confirmed orders are met.
              </p>
            </ScrollReveal>
            <ScrollReveal variant="popIn" delay={0.16}>
              <button
                onClick={() => navigate('/campus-crave')}
                className="px-5 py-3 rounded-xl bg-[#FC4C02] hover:bg-[#E9440A] text-white text-sm font-bold whitespace-nowrap self-start cursor-pointer"
              >
                Open Campus Crave Hub
              </button>
            </ScrollReveal>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {activeDrops.map((drop, idx) => {
              const pct = Math.min(100, Math.round((drop.confirmedCount / drop.minOrders) * 100));
              const isActivated = drop.status === 'ACTIVATED' || drop.status === 'COMPLETED';
              const isCancelled = drop.status === 'CANCELLED_REFUNDED';
              return (
                <StaggerCard
                  key={drop.id}
                  index={idx}
                  staggerSec={0.12}
                  variant="popIn"
                  onClick={() => navigate(`/campus-crave/${drop.id}`)}
                  className="bg-white rounded-[22px] p-5 shadow-sm hover:shadow-md transition-all cursor-pointer flex flex-col justify-between space-y-4"
                >
                  <div>
                    <div className="flex items-center justify-between text-xs font-bold mb-2">
                      <span
                        className={`flex items-center gap-1 ${
                          isActivated ? 'text-[#16A36A]' : isCancelled ? 'text-red-600' : 'text-[#FC4C02]'
                        }`}
                      >
                        <Flame size={14} />{' '}
                        {isActivated ? 'DEAL ACTIVATED' : isCancelled ? 'REFUNDED' : 'LIVE DROP'}
                      </span>
                      <span className="font-mono-num text-[11px] text-[#686868] flex items-center gap-1">
                        <Clock size={12} className="text-[#FC4C02]" />
                        {isCancelled ? 'Expired' : formatCountdown(drop.expiresAt, nowMs)}
                      </span>
                    </div>
                    <h3 className="font-bold text-lg text-[#242424]">{drop.dishName}</h3>
                    <p className="text-xs text-[#686868] mt-0.5">{drop.restaurantName}</p>
                    <div className="flex items-baseline gap-2 mt-2.5 tabular-nums">
                      <span className="text-2xl font-extrabold text-[#FC4C02]">₹{drop.offerPrice}</span>
                      <span className="text-xs text-[#686868] line-through">₹{drop.originalPrice}</span>
                      <span className="text-xs font-semibold text-[#16A36A] truncate">
                        {drop.pickupPoint.split('·')[0]}
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-xs font-semibold mb-1.5 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Users size={12} className="text-[#FC4C02]" />
                        {drop.confirmedCount}/{drop.minOrders} confirmed
                      </span>
                      <span className="text-[#FC4C02]">{pct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#FFF0E8] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isActivated ? 'bg-[#16A36A]' : isCancelled ? 'bg-red-500' : 'bg-[#FC4C02]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </StaggerCard>
              );
            })}

            {campusCravings.slice(0, 2).map((craving, idx) => {
              const joined = craving.participants.some((p) => p.userId === currentUser.id);
              return (
                <StaggerCard
                  key={craving.id}
                  index={activeDrops.length + idx}
                  staggerSec={0.12}
                  variant="popIn"
                  onClick={() => navigate('/campus-crave')}
                  className="bg-white rounded-[22px] p-5 shadow-sm hover:shadow-md transition-all cursor-pointer flex flex-col justify-between space-y-4"
                >
                  <div>
                    <div className="flex items-center justify-between text-xs font-bold mb-2">
                      <span className="text-[#242424] flex items-center gap-1">
                        <Users size={14} className="text-[#FC4C02]" /> DEMAND POOL
                      </span>
                      <span className="text-[#686868]">{craving.preferredTime}</span>
                    </div>
                    <h3 className="font-bold text-lg text-[#242424]">{craving.dishName}</h3>
                    <p className="text-sm text-[#686868] mt-2">
                      <span className="font-extrabold text-[#242424] tabular-nums">
                        {craving.interestedCount} students
                      </span>{' '}
                      want this under ₹{craving.maxBudget}.
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-black/5">
                    {craving.linkedDropId ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/campus-crave/${craving.linkedDropId}`);
                        }}
                        className="text-xs font-bold text-[#16A36A] hover:underline cursor-pointer"
                      >
                        Offer Live · View Drop →
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={joined}
                        onClick={(e) => {
                          e.stopPropagation();
                          requireAuthAction(() => void joinCraving(craving.id, 1));
                        }}
                        className="px-3 py-1.5 rounded-xl bg-[#FFF0E8] hover:bg-[#FC4C02] text-[#FC4C02] hover:text-white text-xs font-bold disabled:opacity-60 transition-colors cursor-pointer"
                      >
                        {joined ? 'Joined Pool' : '+ Join Craving'}
                      </button>
                    )}
                    <ArrowRight size={16} className="text-[#FC4C02]" />
                  </div>
                </StaggerCard>
              );
            })}
          </div>

          {/* 4-Step How Campus Crave Works */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-8 pt-6 border-t border-[#FC4C02]/15">
            {[
              { step: '01', title: 'Post a Craving', desc: 'Share what you want & your target budget.' },
              { step: '02', title: 'Pool Campus Demand', desc: 'Classmates join without paying upfront.' },
              { step: '03', title: 'Restaurant Drops Deal', desc: 'Partner offers group pricing with a min threshold.' },
              { step: '04', title: 'Confirm & Unlock', desc: 'Threshold met = deal active & shared pickup.' },
            ].map((s, idx) => (
              <StaggerCard
                key={s.step}
                index={idx}
                staggerSec={0.11}
                variant="fadeUp"
                className="bg-white/75 rounded-2xl p-4"
              >
                <span className="font-mono-num text-xs font-bold text-[#FC4C02]">{s.step}</span>
                <h4 className="font-bold text-sm text-[#242424] mt-1">{s.title}</h4>
                <p className="text-xs text-[#686868] mt-1 leading-relaxed">{s.desc}</p>
              </StaggerCard>
            ))}
          </div>
        </div>
      </ScrollReveal>

      {/* 3. AI FOOD ASSISTANT PREVIEW + 4. STUDENT PASS COUPONS & REWARDS */}
      <section className="max-w-[1220px] mx-auto px-5 sm:px-8 mt-16 sm:mt-20 grid grid-cols-1 lg:grid-cols-2 gap-6 overflow-x-clip">
        {/* 3. AI Food Assistant Preview with Live Budget Recommendations */}
        <ScrollReveal
          variant="slideLeft"
          className="bg-white rounded-[26px] p-6 sm:p-8 border border-black/5 shadow-sm flex flex-col justify-between space-y-5"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-xs font-bold text-[#FC4C02] uppercase tracking-wider">
                <Bot size={15} /> AI Food Assistant
              </div>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#ECFDF5] text-[#16A36A] tabular-nums">
                Budget Left: ₹{weeklyRemaining}
              </span>
            </div>
            <h3 className="font-display text-2xl font-bold text-[#242424] mt-2">
              Budget-smart meal buddy
            </h3>
            <p className="text-sm text-[#686868] mt-1">
              Grounded in real campus menu prices. Picks fitting your remaining ₹{weeklyRemaining} budget:
            </p>

            {/* Live Budget-Based Dish Picks */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-4">
              {aiBudgetPicks.map((dish, idx) => (
                <StaggerCard
                  key={dish.id}
                  index={idx}
                  staggerSec={0.11}
                  variant="popIn"
                  onClick={() => navigate(`/food/${dish.id}`)}
                  className="p-3 rounded-2xl bg-[#FFF8F4] border border-black/5 flex items-center justify-between gap-2 cursor-pointer hover:bg-[#FFF0E8]"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#242424] truncate">{dish.name}</p>
                    <p className="text-[11px] text-[#686868] truncate">{dish.restaurantName}</p>
                    <p className="text-xs font-extrabold text-[#FC4C02] tabular-nums mt-0.5">₹{dish.price}</p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      addToCart(dish);
                    }}
                    aria-label={`Add ${dish.name}`}
                    className="p-2 rounded-xl bg-white text-[#FC4C02] hover:bg-[#FC4C02] hover:text-white transition-colors shrink-0 cursor-pointer"
                  >
                    <Plus size={14} />
                  </button>
                </StaggerCard>
              ))}
            </div>

            <div className="mt-4 space-y-2">
              {[
                'Find vegetarian meals under ₹120.',
                'Plan my meals for the next seven days.',
              ].map((prompt) => (
                <button
                  key={prompt}
                  onClick={() => navigate(`/ai-assistant?q=${encodeURIComponent(prompt)}`)}
                  className="w-full text-left px-4 py-2.5 rounded-xl bg-[#FFF8F4] hover:bg-[#FFF0E8] text-xs sm:text-sm font-medium text-[#242424] flex items-center justify-between transition-colors cursor-pointer"
                >
                  <span>&ldquo;{prompt}&rdquo;</span>
                  <ArrowRight size={15} className="text-[#FC4C02] shrink-0" />
                </button>
              ))}
            </div>
          </div>
          <ScrollReveal variant="fadeUp" delay={0.18}>
            <button
              onClick={() => navigate('/ai-assistant')}
              className="w-full py-3 rounded-xl bg-[#242424] hover:bg-black text-white text-sm font-bold transition-colors cursor-pointer"
            >
              Chat with AI Food Buddy
            </button>
          </ScrollReveal>
        </ScrollReveal>

        {/* 4. Student Pass Coupons, Discounts & Rewards */}
        <ScrollReveal
          variant="slideRight"
          className="bg-white rounded-[26px] p-6 sm:p-8 border border-black/5 shadow-sm flex flex-col justify-between space-y-5"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-xs font-bold text-[#FC4C02] uppercase tracking-wider">
                <TicketPercent size={15} /> Student Pass &amp; Rewards
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#FFF0E8] text-[#FC4C02] tabular-nums">
                <Award size={12} /> {currentUser.rewardPoints} pts
              </span>
            </div>
            <h3 className="font-display text-2xl font-bold text-[#242424] mt-2">
              Coupons, discounts &amp; pass rewards
            </h3>
            <p className="text-sm text-[#686868] mt-1">
              {currentUser.studentPassActive ? 'Student Pass Active' : 'Free Tier'} · Redeem points for instant ₹ vouchers.
            </p>
            <div className="mt-4 space-y-2.5">
              {ecosystem.coupons.slice(0, 3).map((c, idx) => (
                <StaggerCard
                  key={c.id}
                  index={idx}
                  staggerSec={0.11}
                  variant="fadeUp"
                  className="px-4 py-3 rounded-xl bg-[#FFF8F4] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#242424] truncate">{c.title}</p>
                    <p className="text-xs text-[#686868] tabular-nums">
                      Min ₹{c.minOrderAmount} · Max off ₹{c.maxDiscount}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyCoupon(c.code)}
                    className="inline-flex items-center gap-1.5 font-mono-num text-xs font-bold text-[#FC4C02] bg-white hover:bg-[#FFF0E8] px-2.5 py-1.5 rounded-lg border border-[#FC4C02]/25 shrink-0 cursor-pointer"
                  >
                    <Copy size={11} />
                    {copiedCode === c.code ? 'Copied' : c.code}
                  </button>
                </StaggerCard>
              ))}
            </div>
          </div>
          <ScrollReveal variant="fadeUp" delay={0.18}>
            <button
              onClick={() => navigate('/student-pass')}
              className="w-full py-3 rounded-xl bg-[#FC4C02] hover:bg-[#E9440A] text-white text-sm font-bold transition-colors cursor-pointer"
            >
              Open Student Pass &amp; Redeem Points
            </button>
          </ScrollReveal>
        </ScrollReveal>
      </section>

      {/* POPULAR RESTAURANTS NEAR CAMPUS */}
      <ScrollReveal as="section" variant="fadeUp" className="max-w-[1220px] mx-auto px-5 sm:px-8 mt-16 sm:mt-20">
        <div className="flex items-end justify-between mb-6">
          <ScrollReveal variant="fadeUp">
            <h2 className="font-display text-2xl font-bold text-[#242424]">
              Popular Restaurant Partners Near {selectedCampus.collegeName}
            </h2>
            <p className="text-sm text-[#686868] mt-1">
              Trusted campus kitchens with student-friendly portion pricing ({dataSourceLabel})
            </p>
          </ScrollReveal>
          <ScrollReveal variant="fadeUp" delay={0.14}>
            <button
              onClick={() => navigate('/restaurants')}
              className="text-sm font-bold text-[#FC4C02] hover:underline cursor-pointer"
            >
              All restaurants
            </button>
          </ScrollReveal>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {campusRestaurants.slice(0, 3).map((rest, idx) => (
            <StaggerCard
              key={rest.id}
              index={idx}
              staggerSec={0.12}
              variant="zoomIn"
              onClick={() => navigate(`/restaurants/${rest.id}`)}
              className="group bg-white rounded-[22px] overflow-hidden shadow-sm hover:shadow-md transition-all cursor-pointer border border-black/5"
            >
              <ZoomImageFrame delay={0.08 + idx * 0.1} className="h-44 overflow-hidden bg-[#FFF0E8]">
                <img
                  src={rest.imageUrl}
                  alt={rest.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </ZoomImageFrame>
              <div className="p-5">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-lg text-[#242424] truncate pr-2">{rest.name}</h3>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[#16A36A] shrink-0 tabular-nums">
                    <Star size={13} className="fill-[#16A36A]" /> {rest.rating}
                  </span>
                </div>
                <p className="text-xs text-[#686868] mt-1">
                  {rest.cuisines.join(' · ')} · {rest.deliveryEstimate}
                </p>
                <p className="text-xs font-semibold text-[#FC4C02] mt-2.5 flex items-center gap-1.5">
                  <CheckCircle2 size={14} /> {rest.studentOfferBadge}
                </p>
              </div>
            </StaggerCard>
          ))}
        </div>
      </ScrollReveal>

      {/* 5. CAMPUS COMMUNITY HIGHLIGHTS + 6. SMART STUDENT BUDGET & SAVINGS PREVIEW */}
      <section className="max-w-[1220px] mx-auto px-5 sm:px-8 mt-16 sm:mt-20 grid grid-cols-1 lg:grid-cols-12 gap-6 overflow-x-clip">
        {/* 5. Campus Community Highlights */}
        <ScrollReveal
          variant="slideLeft"
          className="lg:col-span-7 bg-white rounded-[26px] p-6 sm:p-8 border border-black/5 shadow-sm flex flex-col justify-between space-y-5"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-xs font-bold text-[#FC4C02] uppercase tracking-wider">
                <Users size={15} /> Campus Community Highlights
              </div>
              <button
                onClick={() => navigate('/community')}
                className="text-xs font-bold text-[#FC4C02] hover:underline cursor-pointer"
              >
                Open Community →
              </button>
            </div>
            <h3 className="font-display text-2xl font-bold text-[#242424] mt-2">
              Hostel groups, events &amp; food polls
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mt-4">
              {campusPosts.slice(0, 2).map((post, idx) => {
                const joined = post.joinedUserIds?.includes(currentUser.id);
                return (
                  <StaggerCard
                    key={post.id}
                    index={idx}
                    staggerSec={0.12}
                    variant="popIn"
                    className="p-4 rounded-2xl bg-[#FFF8F4] border border-black/5 flex flex-col justify-between space-y-3"
                  >
                    <div>
                      <span className="text-[11px] font-bold text-[#FC4C02] flex items-center gap-1">
                        {post.postType === 'CAMPUS_EVENT' ? <Calendar size={12} /> : <Users size={12} />}
                        {post.postType.replace(/_/g, ' ')} · {post.hostelTag}
                      </span>
                      <p className="font-bold text-sm text-[#242424] mt-1 line-clamp-2">{post.title}</p>
                      <p className="text-xs text-[#686868] mt-1 line-clamp-2">{post.body}</p>
                    </div>
                    <div className="flex items-center justify-between text-xs pt-2 border-t border-black/5">
                      <span className="font-semibold text-[#242424] tabular-nums">
                        {post.memberCount || 1} joined
                      </span>
                      {post.postType !== 'ANNOUNCEMENT' && (
                        <button
                          type="button"
                          disabled={joined}
                          onClick={() => requireAuthAction(() => void joinGroupPost(post.id))}
                          className="px-2.5 py-1 rounded-lg bg-white text-[#FC4C02] hover:bg-[#FC4C02] hover:text-white font-bold disabled:opacity-60 transition-colors cursor-pointer"
                        >
                          {joined ? 'Joined' : 'Join'}
                        </button>
                      )}
                    </div>
                  </StaggerCard>
                );
              })}
            </div>

            {/* Live Poll Quick Vote */}
            {campusPolls[0] && (
              <ScrollReveal variant="fadeUp" delay={0.14} className="mt-4 p-4 rounded-2xl bg-[#FFF8F4] border border-black/5 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="inline-flex items-center gap-1.5 text-[#242424]">
                    <BarChart3 size={14} className="text-[#FC4C02]" /> {campusPolls[0].question}
                  </span>
                  <span className="text-[#686868] tabular-nums">{campusPolls[0].totalVotes} votes</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {campusPolls[0].options.map((opt) => {
                    const pct =
                      campusPolls[0].totalVotes > 0
                        ? Math.round((opt.votes / campusPolls[0].totalVotes) * 100)
                        : 0;
                    const voted = campusPolls[0].votedUserIds.includes(currentUser.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={voted}
                        onClick={() => requireAuthAction(() => void voteOnPoll(campusPolls[0].id, opt.id))}
                        className="text-left p-2.5 rounded-xl bg-white border border-black/8 hover:border-[#FC4C02] text-xs font-semibold cursor-pointer disabled:cursor-default"
                      >
                        <div className="flex justify-between gap-1 tabular-nums">
                          <span className="truncate">{opt.label}</span>
                          <span className="text-[#FC4C02] font-bold shrink-0">{pct}%</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </ScrollReveal>
            )}
          </div>
        </ScrollReveal>

        {/* 6. Smart Student Budget & Savings Preview (Never exposes private data before auth) */}
        <ScrollReveal
          variant="slideRight"
          className="lg:col-span-5 bg-white rounded-[26px] p-6 sm:p-8 border border-black/5 shadow-sm flex flex-col justify-between space-y-5"
        >
          {isAuthenticated && currentUser.role === 'STUDENT' ? (
            <>
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-bold text-[#16A36A] uppercase tracking-wider">
                  <Wallet size={15} /> Smart Student Budget
                </div>
                <h3 className="font-display text-2xl font-bold text-[#242424] mt-2">
                  Your weekly spend &amp; savings
                </h3>
                <p className="text-xs text-[#686868] mt-1">
                  Tracking {currentUser.name}&apos;s confirmed orders &amp; canteen logs live.
                </p>

                <div className="grid grid-cols-2 gap-3 mt-5 tabular-nums">
                  <StaggerCard index={0} variant="popIn" className="p-3.5 rounded-2xl bg-[#FFF8F4]">
                    <p className="text-[11px] text-[#686868]">Weekly Budget</p>
                    <p className="text-xl font-extrabold text-[#242424] mt-0.5">₹{weeklyBudget}</p>
                  </StaggerCard>
                  <StaggerCard index={1} variant="popIn" className="p-3.5 rounded-2xl bg-[#FFF8F4]">
                    <p className="text-[11px] text-[#686868]">Spent This Week</p>
                    <p className="text-xl font-extrabold text-[#FC4C02] mt-0.5">₹{weeklySpent}</p>
                  </StaggerCard>
                  <StaggerCard index={2} variant="popIn" className="p-3.5 rounded-2xl bg-[#ECFDF5]">
                    <p className="text-[11px] text-[#16A36A]">Remaining</p>
                    <p className="text-xl font-extrabold text-[#16A36A] mt-0.5">₹{weeklyRemaining}</p>
                  </StaggerCard>
                  <StaggerCard index={3} variant="popIn" className="p-3.5 rounded-2xl bg-[#ECFDF5]">
                    <p className="text-[11px] text-[#16A36A] flex items-center gap-1">
                      <TrendingDown size={12} /> Total Saved
                    </p>
                    <p className="text-xl font-extrabold text-[#16A36A] mt-0.5">₹{totalSaved}</p>
                  </StaggerCard>
                </div>

                <div className="mt-5">
                  <div className="flex justify-between text-xs font-bold mb-1.5 tabular-nums">
                    <span>Budget Used</span>
                    <span>{budgetPctUsed}%</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[#FFF0E8] overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      whileInView={{ width: `${budgetPctUsed}%` }}
                      viewport={{ once: true, amount: 0.2 }}
                      transition={{ duration: 0.75, delay: 0.15, ease: SCROLL_EASE }}
                      className={`h-full rounded-full ${
                        budgetPctUsed >= 90 ? 'bg-red-600' : budgetPctUsed >= 75 ? 'bg-amber-500' : 'bg-[#16A36A]'
                      }`}
                    />
                  </div>
                </div>
              </div>

              <ScrollReveal variant="fadeUp" delay={0.2}>
                <button
                  onClick={() => navigate('/budget')}
                  className="w-full py-3 rounded-xl bg-[#16A36A] hover:bg-emerald-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  Open Smart Budget Analytics <ArrowRight size={15} />
                </button>
              </ScrollReveal>
            </>
          ) : (
            <>
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-bold text-[#16A36A] uppercase tracking-wider">
                  <Wallet size={15} /> Smart Student Budget
                </div>
                <h3 className="font-display text-2xl font-bold text-[#242424] mt-2">
                  Stay under budget every week
                </h3>
                <p className="text-xs text-[#686868] mt-1">
                  Sign in as a student to track live orders, hostel canteen spending, savings streaks &amp; threshold alerts.
                </p>

                <div className="grid grid-cols-2 gap-3 mt-5 tabular-nums">
                  <StaggerCard index={0} variant="popIn" className="p-3.5 rounded-2xl bg-[#FFF8F4]">
                    <p className="text-[11px] text-[#686868]">Default Target</p>
                    <p className="text-xl font-extrabold text-[#242424] mt-0.5">₹700 / wk</p>
                  </StaggerCard>
                  <StaggerCard index={1} variant="popIn" className="p-3.5 rounded-2xl bg-[#ECFDF5]">
                    <p className="text-[11px] text-[#16A36A]">Avg Campus Savings</p>
                    <p className="text-xl font-extrabold text-[#16A36A] mt-0.5">Up to 30%</p>
                  </StaggerCard>
                </div>
              </div>

              <ScrollReveal variant="fadeUp" delay={0.18}>
                <button
                  onClick={() => navigate('/login')}
                  className="w-full py-3 rounded-xl bg-[#FC4C02] hover:bg-[#E9440A] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  Sign In to Track Your Budget <ArrowRight size={15} />
                </button>
              </ScrollReveal>
            </>
          )}
        </ScrollReveal>
      </section>

      {/* 7. RESTAURANT PARTNER REGISTRATION CALL-TO-ACTION */}
      <ScrollReveal as="section" variant="zoomIn" className="max-w-[1220px] mx-auto px-5 sm:px-8 mt-16 sm:mt-20">
        <div className="bg-[#242424] text-white rounded-[28px] p-7 sm:p-10 shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <ScrollReveal variant="fadeUp" className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#FF8A54]">
              <Store size={15} /> For Campus Restaurants &amp; Kitchens
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
              Turn campus cravings into guaranteed batch orders
            </h2>
            <p className="text-sm text-white/75 leading-relaxed">
              Partner with Swiggy Student near {selectedCampus.collegeName} ({selectedCampus.activeStudents.toLocaleString('en-IN')} active students). View aggregated demand pools, launch minimum-order Food Drops, and publish student offers.
            </p>
          </ScrollReveal>

          <ScrollReveal variant="popIn" delay={0.18} className="flex flex-wrap gap-3 shrink-0">
            <button
              onClick={() => navigate('/restaurant/onboarding')}
              className="px-5 py-3 rounded-xl bg-[#FC4C02] hover:bg-[#E9440A] text-white text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Sparkles size={15} /> Register as Partner
            </button>
            <button
              onClick={() => navigate('/restaurant/dashboard')}
              className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              Open Partner Portal <ArrowRight size={15} />
            </button>
          </ScrollReveal>
        </div>
      </ScrollReveal>
    </div>
    </MotionConfig>
  );
};
