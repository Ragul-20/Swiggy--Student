import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Copy,
  Gift,
  Plus,
  Share2,
  Sparkles,
  TicketPercent,
  Trash2,
  TrendingDown,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DishVisual } from '../components/DishVisual.tsx';
import { useApp } from '../context/AppContext.tsx';
import { apiClient } from '../lib/api.ts';

export const StudentPassPage: React.FC = () => {
  const {
    currentUser,
    selectedCampus,
    ecosystem,
    cartCount,
    setPendingCouponCode,
    redeemRewardPoints,
    claimReferralBonus,
    updateCurrentUserProfile,
    pushToast,
    navigate,
  } = useApp();
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [leaders, setLeaders] = useState<
    Array<{ id: string; name: string; rewardPoints: number; verificationStatus: string; reviewCount: number }>
  >([]);

  useEffect(() => {
    let active = true;
    void apiClient.getLeaderboard(selectedCampus.id).then((res) => {
      if (active && res.ok && res.data?.leaders) {
        setLeaders(res.data.leaders);
      }
    });
    return () => {
      active = false;
    };
  }, [selectedCampus.id, currentUser.rewardPoints]);

  const myOrders = ecosystem.orders.filter(
    (o) => o.userId === currentUser.id && o.status !== 'CANCELLED'
  );
  const totalSaved = myOrders.reduce((s, o) => s + o.discount, 0);

  const handleCopy = (code: string) => {
    try {
      void navigator.clipboard?.writeText(code)?.catch(() => { });
    } catch {
      // Ignore clipboard permission errors in restricted contexts
    }
    setCopiedCode(code);
    pushToast(`Copied coupon ${code} — apply it in Cart`, 'success');
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleApplyCoupon = (code: string) => {
    setPendingCouponCode(code);
    if (cartCount > 0) {
      navigate('/cart');
    } else {
      pushToast(`${code} pre-selected! Add a dish to apply at checkout.`, 'info');
      navigate('/discover');
    }
  };

  const rewardTiers = [
    { cost: 150, title: '₹30 Off Any Campus Order', value: 30, minOrder: 80 },
    { cost: 250, title: '₹50 Hostel Feast Voucher', value: 50, minOrder: 120 },
    { cost: 400, title: '₹85 Exam Week Mega Saver', value: 85, minOrder: 199 },
  ];

  const handleReferralBonus = async () => {
    const refCode = `SWIGGY-${currentUser.name.split(' ')[0].toUpperCase()}-CAMPUS`;
    try {
      void navigator.clipboard?.writeText(refCode)?.catch(() => { });
    } catch {
      // Ignore clipboard permission errors in restricted contexts
    }
    const credited = await claimReferralBonus();
    if (credited) {
      pushToast(`Referral code ${refCode} copied! +100 demo bonus points credited.`, 'success');
    }
  };

  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Digital Membership Card */}
      <div className="bg-gradient-to-br from-[#242424] to-[#111111] text-white rounded-[28px] p-7 sm:p-10 shadow-xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-7 space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-[#FF8A54]">
            Swiggy Student Pass · {currentUser.studentPassActive ? 'Active Membership' : 'Standard Tier'}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight">
            {currentUser.name}
          </h1>
          <p className="text-sm text-white/75">
            {selectedCampus.collegeName} · Student Verification:{' '}
            <span className="text-[#16A36A] font-semibold">
              Verified (Demo{currentUser.collegeIdNumber ? ` · ${currentUser.collegeIdNumber}` : ''})
            </span>
          </p>

          <div className="grid grid-cols-3 gap-4 pt-4 max-w-md tabular-nums">
            <div>
              <p className="text-xs text-white/60">Reward Points</p>
              <p className="text-2xl font-extrabold text-[#FF8A54]">{currentUser.rewardPoints}</p>
            </div>
            <div>
              <p className="text-xs text-white/60">Total Saved</p>
              <p className="text-2xl font-extrabold text-[#16A36A]">₹{totalSaved}</p>
            </div>
            <div>
              <p className="text-xs text-white/60">Member Status</p>
              <p className="text-base font-bold mt-1">{currentUser.studentPassActive ? 'Pass Pro' : 'Free'}</p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white/10 rounded-[22px] p-5 space-y-3 border border-white/15">
          <p className="text-xs font-bold uppercase tracking-wider text-[#FF8A54]">Included Benefits</p>
          <ul className="text-xs space-y-2 text-white/85">
            <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-[#16A36A] shrink-0" /> 10% off selected campus restaurants (up to ₹45/order)</li>
            <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-[#16A36A] shrink-0" /> ₹50 off Hostel Group &amp; Birthday Bundles</li>
            <li className="flex items-center gap-2"><Gift size={14} className="text-[#FF8A54] shrink-0" /> Earn +10–25 reward points on every order &amp; drop</li>
            <li className="flex items-center gap-2"><Sparkles size={14} className="text-[#FF8A54] shrink-0" /> Referral Bonus: +100 pts per classmate signup</li>
          </ul>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              onClick={() => void updateCurrentUserProfile({ studentPassActive: !currentUser.studentPassActive })}
              className="py-2.5 rounded-xl bg-[#FC4C02] hover:bg-[#E9440A] text-white text-xs font-bold transition-colors cursor-pointer"
            >
              {currentUser.studentPassActive ? 'Pause Demo Pass' : 'Activate Pass'}
            </button>
            <button
              onClick={() => void handleReferralBonus()}
              className="py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Share2 size={13} /> Refer (+100 pts)
            </button>
          </div>
        </div>
      </div>

      {/* Redeem Reward Points */}
      <div className="bg-white rounded-[24px] p-6 border border-black/8 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-bold text-[#242424] flex items-center gap-2">
              <Award size={19} className="text-[#FC4C02]" /> Redeem Student Pass Rewards
            </h2>
            <p className="text-xs text-[#686868] mt-0.5">
              Convert your earned points into instant discount vouchers valid across campus restaurants.
            </p>
          </div>
          <span className="px-3.5 py-1.5 rounded-xl bg-[#FFF0E8] text-[#FC4C02] text-xs font-extrabold tabular-nums">
            Balance: {currentUser.rewardPoints} pts
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {rewardTiers.map((tier) => {
            const canAfford = currentUser.rewardPoints >= tier.cost;
            return (
              <div
                key={tier.cost}
                className="p-4 rounded-2xl bg-[#FFF8F4] border border-black/5 flex flex-col justify-between space-y-3"
              >
                <div>
                  <span className="text-xs font-extrabold text-[#FC4C02] tabular-nums">{tier.cost} Points</span>
                  <h3 className="font-bold text-sm text-[#242424] mt-1">{tier.title}</h3>
                  <p className="text-xs text-[#686868] mt-0.5">Min order ₹{tier.minOrder}</p>
                </div>
                <button
                  onClick={() => redeemRewardPoints(tier.cost, tier.title, tier.value, tier.minOrder)}
                  disabled={!canAfford}
                  className="w-full py-2 rounded-xl bg-[#242424] hover:bg-black text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
                >
                  {canAfford ? `Redeem for ₹${tier.value} Off` : `Need ${tier.cost - currentUser.rewardPoints} more pts`}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Coupon Wallet */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#242424]">Student Coupon Wallet</h2>
            <p className="text-xs text-[#686868] mt-0.5">
              Clear rules on minimum orders, max discount caps, expiry, and redemption limits.
            </p>
          </div>
          <button
            onClick={() => navigate('/cart')}
            className="text-xs font-bold text-[#FC4C02] hover:underline cursor-pointer"
          >
            Go to Cart →
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {ecosystem.coupons.map((cp) => {
            const remainingUses = Math.max(0, cp.redemptionLimit - cp.usedCount);
            return (
              <div
                key={cp.id}
                className="bg-white rounded-[22px] p-5 border border-black/8 shadow-sm flex flex-col justify-between space-y-4"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono-num text-sm font-extrabold text-[#FC4C02] bg-[#FFF0E8] px-3 py-1 rounded-lg">
                      {cp.code}
                    </span>
                    <span className="text-[11px] font-semibold text-[#686868] tabular-nums">
                      {remainingUses}/{cp.redemptionLimit} left
                    </span>
                  </div>
                  <h3 className="font-bold text-base text-[#242424] mt-3">{cp.title}</h3>
                  <p className="text-xs text-[#686868] mt-1 leading-relaxed">{cp.description}</p>
                </div>

                <div className="pt-3 border-t border-black/5 space-y-2.5 text-[11px] text-[#686868] tabular-nums">
                  <div className="flex justify-between">
                    <span>Min Order: ₹{cp.minOrderAmount}</span>
                    <span>Max Off: ₹{cp.maxDiscount}</span>
                    <span>Exp: {cp.expiresAt}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <button
                      onClick={() => handleCopy(cp.code)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#686868] hover:text-[#242424] cursor-pointer"
                    >
                      <Copy size={13} /> {copiedCode === cp.code ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      onClick={() => handleApplyCoupon(cp.code)}
                      disabled={remainingUses === 0}
                      className="px-3.5 py-1.5 rounded-xl bg-[#FFF0E8] hover:bg-[#FC4C02] text-[#FC4C02] hover:text-white text-xs font-bold transition-colors disabled:opacity-40 cursor-pointer"
                    >
                      Apply in Cart →
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Gamification Badges, Savings Milestones & Campus Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white rounded-[24px] p-6 border border-black/5 shadow-sm space-y-4">
          <h2 className="font-display text-lg font-bold text-[#242424] flex items-center gap-2">
            <Award size={18} className="text-[#FC4C02]" /> Campus Foodie Badges &amp; Milestones
          </h2>
          {(() => {
            const myReviewCount = (ecosystem.reviews || []).filter((r) => r.userId === currentUser.id).length;
            const myDropsCount = ecosystem.foodDrops.filter((d) =>
              d.confirmations.some((c) => c.userId === currentUser.id)
            ).length;
            const badges = [
              {
                name: 'Campus Explorer',
                desc: 'Completed 2+ verified campus orders',
                earned: myOrders.length >= 2,
              },
              {
                name: 'Crave Squad Pioneer',
                desc: 'Confirmed a Campus Crave batch deal',
                earned: myDropsCount >= 1,
              },
              {
                name: 'Verified Dish Critic',
                desc: 'Published a post-delivery 5-star dish review',
                earned: myReviewCount >= 1,
              },
              {
                name: 'Savings Champion',
                desc: 'Saved ₹50+ via coupons or group drops',
                earned: totalSaved >= 50,
              },
            ];
            return (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {badges.map((b) => (
                  <div
                    key={b.name}
                    className={`p-3.5 rounded-2xl border ${
                      b.earned ? 'bg-[#FFF8F4] border-[#FC4C02]/30' : 'bg-black/[0.02] border-black/5 opacity-65'
                    }`}
                  >
                    <p className="text-xs font-extrabold text-[#242424] flex items-center justify-between gap-2">
                      <span>{b.name}</span>
                      <span className={b.earned ? 'text-[#16A36A]' : 'text-[#686868]'}>
                        {b.earned ? 'Unlocked' : 'Locked'}
                      </span>
                    </p>
                    <p className="text-[11px] text-[#686868] mt-1">{b.desc}</p>
                  </div>
                ))}
              </div>
            );
          })()}
          <div className="pt-2 border-t border-black/5">
            <div className="flex justify-between text-xs font-bold mb-1.5 tabular-nums">
              <span>Next Savings Milestone (₹100 saved)</span>
              <span className="text-[#16A36A]">₹{Math.min(100, totalSaved)} / ₹100</span>
            </div>
            <div className="h-2.5 rounded-full bg-black/5 overflow-hidden">
              <div
                className="h-full bg-[#16A36A] rounded-full transition-all"
                style={{ width: `${Math.min(100, totalSaved)}%` }}
              />
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white rounded-[24px] p-6 border border-black/5 shadow-sm space-y-4">
          <h2 className="font-display text-lg font-bold text-[#242424] flex items-center gap-2">
            <Sparkles size={18} className="text-[#FC4C02]" /> Monthly {selectedCampus.collegeName} Leaderboard
          </h2>
          {leaders.length === 0 ? (
            <p className="text-xs text-[#686868]">Loading campus leaderboard...</p>
          ) : (
            <div className="divide-y divide-black/5">
              {leaders.map((leader, idx) => (
                <div
                  key={leader.id}
                  className={`py-2.5 flex items-center justify-between text-xs ${
                    leader.id === currentUser.id ? 'font-extrabold text-[#FC4C02]' : 'text-[#242424]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="w-6 h-6 rounded-full bg-[#FFF0E8] text-[#FC4C02] font-extrabold flex items-center justify-center tabular-nums">
                      #{idx + 1}
                    </span>
                    <div>
                      <p className="font-bold">
                        {leader.name} {leader.id === currentUser.id ? '(You)' : ''}
                      </p>
                      <p className="text-[11px] text-[#686868]">
                        {leader.reviewCount} verified reviews
                      </p>
                    </div>
                  </div>
                  <span className="font-extrabold tabular-nums">{leader.rewardPoints} pts</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Savings History */}
      <div className="bg-white rounded-[24px] p-6 border border-black/5 shadow-sm">
        <h2 className="font-display text-lg font-bold text-[#242424] flex items-center gap-2 mb-4">
          <TicketPercent size={18} className="text-[#16A36A]" /> Your Student Savings History
        </h2>
        {myOrders.filter((o) => o.discount > 0).length === 0 ? (
          <p className="text-sm text-[#686868]">
            Apply a student coupon at checkout or join a Campus Crave Food Drop to start tracking your savings here.
          </p>
        ) : (
          <div className="divide-y divide-black/5">
            {myOrders
              .filter((o) => o.discount > 0)
              .map((o) => (
                <div key={o.id} className="py-3 flex items-center justify-between text-sm">
                  <div>
                    <p className="font-bold text-[#242424]">{o.restaurantName}</p>
                    <p className="text-xs text-[#686868]">
                      Code {o.couponCode || 'PASS'} applied on order #{o.id}
                    </p>
                  </div>
                  <span className="font-extrabold text-[#16A36A] tabular-nums">Saved ₹{o.discount}</span>
                </div>
              ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const SmartBudgetPage: React.FC = () => {
  const {
    currentUser,
    ecosystem,
    updateCurrentUserProfile,
    addManualExpense,
    deleteManualExpense,
    addToCart,
    navigate,
  } = useApp();

  const [editingBudget, setEditingBudget] = useState(false);
  const [periodMode, setPeriodMode] = useState<'DAILY' | 'WEEKLY' | 'MONTHLY'>('WEEKLY');
  const [dailyInput, setDailyInput] = useState(currentUser.dailyBudget || 150);
  const [weeklyInput, setWeeklyInput] = useState(currentUser.weeklyBudget || 700);
  const [monthlyInput, setMonthlyInput] = useState(currentUser.monthlyBudget || 2800);

  useEffect(() => {
    setDailyInput(currentUser.dailyBudget || 150);
    setWeeklyInput(currentUser.weeklyBudget || 700);
    setMonthlyInput(currentUser.monthlyBudget || 2800);
  }, [currentUser.id, currentUser.dailyBudget, currentUser.weeklyBudget, currentUser.monthlyBudget]);

  // Manual canteen / cash snack expense form
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState(40);
  const [expCat, setExpCat] = useState('Campus Canteen');

  // ONLY non-cancelled confirmed orders + manual canteen expenses count towards spending
  const myOrders = useMemo(
    () => ecosystem.orders.filter((o) => o.userId === currentUser.id && o.status !== 'CANCELLED'),
    [ecosystem.orders, currentUser.id]
  );
  const myManualExpenses = useMemo(
    () => (ecosystem.manualExpenses || []).filter((e) => e.userId === currentUser.id),
    [ecosystem.manualExpenses, currentUser.id]
  );

  const ordersSpent = useMemo(() => myOrders.reduce((sum, o) => sum + o.totalAmount, 0), [myOrders]);
  const heldAmount = useMemo(
    () => myOrders.filter((o) => o.paymentStatus === 'SIMULATED_HELD').reduce((sum, o) => sum + o.totalAmount, 0),
    [myOrders]
  );
  const manualSpent = useMemo(() => myManualExpenses.reduce((sum, e) => sum + e.amount, 0), [myManualExpenses]);
  const totalSpent = ordersSpent + manualSpent;
  const alertThreshold = currentUser.budgetAlertThreshold || 80;

  const couponSavings = useMemo(
    () => myOrders.filter((o) => o.couponCode !== 'CRAVEDROP').reduce((sum, o) => sum + o.discount, 0),
    [myOrders]
  );
  const craveDropSavings = useMemo(
    () => myOrders.filter((o) => o.couponCode === 'CRAVEDROP').reduce((sum, o) => sum + o.discount, 0),
    [myOrders]
  );
  const totalSaved = couponSavings + craveDropSavings;

  const dailyBudget = currentUser.dailyBudget || 150;
  const weeklyBudget = currentUser.weeklyBudget || 700;
  const monthlyBudget = currentUser.monthlyBudget || 2800;
  const todayLabel = new Date().toLocaleDateString('en-IN', { weekday: 'short' });
  const todaySpent = useMemo(
    () =>
      myOrders.filter((o) => o.dayLabel === todayLabel).reduce((s, o) => s + o.totalAmount, 0) +
      myManualExpenses.filter((e) => e.dayLabel === todayLabel).reduce((s, e) => s + e.amount, 0),
    [myOrders, myManualExpenses, todayLabel]
  );
  const activeBudget =
    periodMode === 'DAILY' ? dailyBudget : periodMode === 'WEEKLY' ? weeklyBudget : monthlyBudget;
  const periodSpent = periodMode === 'DAILY' ? todaySpent : totalSpent;
  const remainingBudget = Math.max(0, activeBudget - periodSpent);
  const pctUsed = Math.min(100, Math.round((periodSpent / Math.max(1, activeBudget)) * 100));
  const avgMeal = myOrders.length > 0 ? Math.round(ordersSpent / myOrders.length) : 0;
  const safeDailyBudget =
    periodMode === 'DAILY'
      ? remainingBudget
      : periodMode === 'WEEKLY'
        ? Math.round(remainingBudget / 3)
        : Math.round(remainingBudget / 15);

  const dailyChartData = useMemo(() => {
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    return days.map((d) => {
      const orderAmt = myOrders.filter((o) => o.dayLabel === d).reduce((s, o) => s + o.totalAmount, 0);
      const cashAmt = myManualExpenses.filter((e) => e.dayLabel === d).reduce((s, e) => s + e.amount, 0);
      return { day: d, spent: orderAmt + cashAmt };
    });
  }, [myOrders, myManualExpenses]);

  const categoryBreakdown = useMemo(() => {
    const map: Record<string, number> = {};
    myOrders.forEach((o) => {
      o.items.forEach((item) => {
        const key = item.category || 'Meals';
        map[key] = (map[key] || 0) + item.price * item.quantity;
      });
    });
    myManualExpenses.forEach((e) => {
      map[e.category] = (map[e.category] || 0) + e.amount;
    });
    return Object.entries(map).map(([name, amount]) => ({ name, amount }));
  }, [myOrders, myManualExpenses]);

  const recommendedUnderRemaining = ecosystem.menuItems
    .filter((m) => m.isAvailable && m.price <= Math.max(60, Math.min(remainingBudget || 99, 120)))
    .slice(0, 4);

  const handleSaveBudgets = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateCurrentUserProfile({
      dailyBudget: Number(dailyInput),
      weeklyBudget: Number(weeklyInput),
      monthlyBudget: Number(monthlyInput),
    });
    setEditingBudget(false);
  };

  const handleAddManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!expTitle.trim()) return;
    addManualExpense({ title: expTitle, amount: expAmount, category: expCat });
    setExpTitle('');
    setExpAmount(40);
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#FC4C02]">
            Smart Student Budget
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#242424] mt-1">
            Eat better. Spend smarter.
          </h1>
          <p className="text-sm text-[#686868] mt-1">
            Connected live to {currentUser.name}&apos;s confirmed orders &amp; canteen logs. Refunded or unconfirmed cravings never count as spending.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start">
          <div className="inline-flex bg-white p-1 rounded-xl border border-black/10 text-xs font-bold">
            <button
              onClick={() => setPeriodMode('DAILY')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer ${periodMode === 'DAILY' ? 'bg-[#FC4C02] text-white' : 'text-[#686868]'
                }`}
            >
              Daily
            </button>
            <button
              onClick={() => setPeriodMode('WEEKLY')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer ${periodMode === 'WEEKLY' ? 'bg-[#FC4C02] text-white' : 'text-[#686868]'
                }`}
            >
              Weekly
            </button>
            <button
              onClick={() => setPeriodMode('MONTHLY')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer ${periodMode === 'MONTHLY' ? 'bg-[#FC4C02] text-white' : 'text-[#686868]'
                }`}
            >
              Monthly
            </button>
          </div>
          <button
            onClick={() => setEditingBudget((v) => !v)}
            className="px-4 py-2.5 rounded-xl bg-white border border-black/10 text-xs font-bold hover:border-[#FC4C02] cursor-pointer"
          >
            {editingBudget ? 'Close Editor' : 'Adjust Limits'}
          </button>
        </div>
      </div>

      {editingBudget && (
        <form
          onSubmit={handleSaveBudgets}
          className="bg-white rounded-[22px] p-5 border border-[#FC4C02]/30 shadow-sm grid grid-cols-1 sm:grid-cols-4 gap-4 items-end"
        >
          <div>
            <label className="block text-xs font-bold text-[#686868] mb-1">Weekly Budget (₹)</label>
            <input
              type="number"
              min={200}
              max={10000}
              value={weeklyInput}
              onChange={(e) => setWeeklyInput(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#686868] mb-1">Monthly Budget (₹)</label>
            <input
              type="number"
              min={800}
              max={40000}
              value={monthlyInput}
              onChange={(e) => setMonthlyInput(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#686868] mb-1">Daily Budget (₹)</label>
            <input
              type="number"
              min={50}
              max={5000}
              value={dailyInput}
              onChange={(e) => setDailyInput(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm tabular-nums"
            />
          </div>
          <button
            type="submit"
            className="py-2.5 px-5 rounded-xl bg-[#FC4C02] text-white text-xs font-bold cursor-pointer"
          >
            Save Budget Targets
          </button>
        </form>
      )}

      {/* Alert Banner if >= configured threshold */}
      {pctUsed >= alertThreshold && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertTriangle size={20} className="text-amber-600 shrink-0" />
            <p className="text-sm font-semibold text-amber-900">
              Budget Alert ({alertThreshold}% limit): You have used {pctUsed}% of your ₹{activeBudget} {periodMode.toLowerCase()} budget. Switch to meals under ₹99 or Campus Crave drops.
            </p>
          </div>
          <button
            onClick={() => navigate('/ai-assistant')}
            className="px-3.5 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold shrink-0 cursor-pointer"
          >
            Ask AI Buddy
          </button>
        </div>
      )}

      {/* 4 Core Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
        <div className="bg-white rounded-[22px] p-5 border border-black/5 shadow-sm">
          <p className="text-xs text-[#686868] flex items-center gap-1.5">
            <Wallet size={14} className="text-[#FC4C02]" /> {periodMode === 'WEEKLY' ? 'Weekly' : 'Monthly'} Limit
          </p>
          <p className="text-2xl font-extrabold text-[#242424] mt-1">₹{activeBudget}</p>
          <p className="text-xs text-[#686868] mt-1">
            {periodMode === 'WEEKLY' ? `Monthly: ₹${monthlyBudget}` : `Weekly: ₹${weeklyBudget}`}
          </p>
        </div>
        <div className="bg-white rounded-[22px] p-5 border border-black/5 shadow-sm">
          <p className="text-xs text-[#686868]">Total Tracked Spend</p>
          <p className="text-2xl font-extrabold text-[#FC4C02] mt-1">₹{totalSpent}</p>
          <p className="text-xs text-[#686868] mt-1">
            {myOrders.length} orders · {myManualExpenses.length} canteen{heldAmount > 0 ? ` · ₹${heldAmount} held` : ''}
          </p>
        </div>
        <div className="bg-white rounded-[22px] p-5 border border-black/5 shadow-sm">
          <p className="text-xs text-[#686868]">Remaining Budget</p>
          <p className="text-2xl font-extrabold text-[#16A36A] mt-1">₹{remainingBudget}</p>
          <p className="text-xs text-[#686868] mt-1">
            Safe pace: ~₹{safeDailyBudget}/day · Avg ₹{avgMeal}
          </p>
        </div>
        <div className="bg-white rounded-[22px] p-5 border border-black/5 shadow-sm">
          <p className="text-xs text-[#686868] flex items-center gap-1.5">
            <TrendingDown size={14} className="text-[#16A36A]" /> Student Savings
          </p>
          <p className="text-2xl font-extrabold text-[#16A36A] mt-1">₹{totalSaved}</p>
          <p className="text-xs text-[#686868] mt-1">
            Pass ₹{couponSavings} · Crave ₹{craveDropSavings}
          </p>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="bg-white rounded-[24px] p-6 border border-black/5 shadow-sm">
        <div className="flex justify-between text-sm font-bold mb-2 tabular-nums">
          <span>{periodMode === 'WEEKLY' ? 'Weekly' : 'Monthly'} Budget Usage ({pctUsed}%)</span>
          <span>₹{totalSpent} / ₹{activeBudget}</span>
        </div>
        <div className="h-3.5 rounded-full bg-[#FFF0E8] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${pctUsed >= 90 ? 'bg-red-600' : pctUsed >= 75 ? 'bg-amber-500' : 'bg-[#16A36A]'
              }`}
            style={{ width: `${pctUsed}%` }}
          />
        </div>
      </div>

      {/* Recharts Visualizations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-[24px] p-6 border border-black/5 shadow-sm">
          <h2 className="font-display text-lg font-bold text-[#242424] mb-4">Daily Spending Chart (₹)</h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0e6df" />
                <XAxis dataKey="day" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={(val) => [`₹${val ?? 0}`, 'Spent']} />
                <Bar dataKey="spent" fill="#FC4C02" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-[24px] p-6 border border-black/5 shadow-sm">
          <h2 className="font-display text-lg font-bold text-[#242424] mb-4">Spending by Food Category (₹)</h2>
          {categoryBreakdown.length === 0 ? (
            <p className="text-sm text-[#686868]">Place a demo order or log a canteen snack to view your breakdown.</p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryBreakdown} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0e6df" />
                  <XAxis type="number" tick={{ fontSize: 12 }} />
                  <YAxis dataKey="name" type="category" width={125} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val) => [`₹${val ?? 0}`, 'Amount']} />
                  <Bar dataKey="amount" fill="#16A36A" radius={[0, 8, 8, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Quick Canteen / Offline Snack Logger */}
      <div className="bg-white rounded-[24px] p-6 border border-black/5 shadow-sm space-y-4">
        <div>
          <h2 className="font-display text-lg font-bold text-[#242424]">Log Canteen or Cash Bite</h2>
          <p className="text-xs text-[#686868]">
            Track chai, mess extras, or cash snacks alongside your Swiggy Student orders.
          </p>
        </div>
        <form onSubmit={handleAddManual} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            type="text"
            required
            value={expTitle}
            onChange={(e) => setExpTitle(e.target.value)}
            placeholder="e.g. Hostel Tea & Samosa"
            className="sm:col-span-2 px-3.5 py-2.5 rounded-xl border border-black/15 text-sm"
          />
          <input
            type="number"
            min={5}
            max={2000}
            value={expAmount}
            onChange={(e) => setExpAmount(Number(e.target.value))}
            className="px-3.5 py-2.5 rounded-xl border border-black/15 text-sm tabular-nums"
          />
          <div className="flex gap-2">
            <select
              value={expCat}
              onChange={(e) => setExpCat(e.target.value)}
              className="flex-1 px-3 py-2.5 rounded-xl border border-black/15 text-xs font-semibold bg-white"
            >
              <option value="Campus Canteen">Canteen</option>
              <option value="Snacks & Chai">Snacks &amp; Chai</option>
              <option value="Mess Extra">Mess Extra</option>
            </select>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-[#FC4C02] text-white text-xs font-bold cursor-pointer"
            >
              + Log
            </button>
          </div>
        </form>
        {myManualExpenses.length > 0 && (
          <div className="divide-y divide-black/5 pt-2">
            {myManualExpenses.map((e) => (
              <div key={e.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <span className="font-bold text-[#242424]">{e.title}</span>
                  <span className="text-[#686868] ml-2">· {e.category} ({e.dayLabel})</span>
                </div>
                <div className="flex items-center gap-3 tabular-nums">
                  <span className="font-extrabold text-[#FC4C02]">₹{e.amount}</span>
                  <button
                    onClick={() => deleteManualExpense(e.id)}
                    className="text-[#686868] hover:text-red-600 cursor-pointer"
                    aria-label="Remove logged expense"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Affordable Meal Recommendations Fitting Remaining Budget */}
      <div>
        <h2 className="font-display text-xl font-bold text-[#242424] mb-4">
          Meals Fitting Your Remaining Budget
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {recommendedUnderRemaining.map((item) => (
            <div
              key={item.id}
              className="bg-white rounded-[22px] overflow-hidden border border-black/5 shadow-sm flex flex-col justify-between"
            >
              <div onClick={() => navigate(`/food/${item.id}`)} className="cursor-pointer">
                <DishVisual item={item} className="h-32 w-full" />
                <div className="p-4">
                  <h3 className="font-bold text-sm text-[#242424] line-clamp-1">{item.name}</h3>
                  <p className="text-xs text-[#686868]">{item.restaurantName}</p>
                </div>
              </div>
              <div className="px-4 pb-4 flex items-center justify-between">
                <span className="font-extrabold text-sm tabular-nums">₹{item.price}</span>
                <button
                  onClick={() => addToCart(item)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#FFF0E8] hover:bg-[#FC4C02] text-[#FC4C02] hover:text-white text-xs font-bold cursor-pointer"
                >
                  <Plus size={13} /> Add
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
