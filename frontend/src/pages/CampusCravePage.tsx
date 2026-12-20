import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Flame,
  MapPin,
  Minus,
  Plus,
  Search,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { previewSlotSplitPricing } from '../lib/deliveryFee.ts';
import type { FoodDrop } from '../types/swiggy.ts';

function formatCountdown(expiresAtIso: string, nowMs: number) {
  const diff = Math.max(0, new Date(expiresAtIso).getTime() - nowMs);
  const hrs = Math.floor(diff / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  const secs = Math.floor((diff % 60000) / 1000);
  return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

export const CampusCravePage: React.FC<{ dropId?: string; cravingId?: string }> = ({
  dropId,
  cravingId,
}) => {
  const {
    ecosystem,
    demoAccounts,
    selectedCampusId,
    selectedCampus,
    currentUser,
    switchDemoUser,
    isDemoModeEnabled,
    findCompatibleCravings,
    createCraving,
    joinCraving,
    leaveCraving,
    confirmFoodDropOrder,
    advanceFoodDropPrepStage,
    simulateExpireDrop,
    completeFoodDrop,
    navigate,
  } = useApp();

  const [tab, setTab] = useState<'FEED' | 'MY_CRAVINGS'>('FEED');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OPEN' | 'ACTIVATED' | 'CANCELLED_REFUNDED'>('ALL');
  const [craveSearch, setCraveSearch] = useState('');
  const [showPostForm, setShowPostForm] = useState(false);
  const [dishName, setDishName] = useState('');
  const [category, setCategory] = useState('Biryani');
  const [maxBudget, setMaxBudget] = useState(120);
  const [preferredTime, setPreferredTime] = useState('Tonight, 8:30 PM');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Escrow Confirmation Modal state
  const [confirmingDrop, setConfirmingDrop] = useState<FoodDrop | null>(null);
  const [confirmQty, setConfirmQty] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState<'UPI_DEMO' | 'STUDENT_WALLET'>('UPI_DEMO');
  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [submittingConfirm, setSubmittingConfirm] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const pricing = ecosystem.craveDeliveryPricing || {
    regularDeliveryFee: 40,
    campusCraveDeliveryFee: 10,
    potentialSavings: 30,
    maxBatchSize: 10,
    isPrototypePricing: true as const,
  };
  const pricingLabel =
    'Illustrative Prototype Pricing (Not official Swiggy prices · ₹0 student subscription)';

  const campusSlots = (ecosystem.deliverySlots || [])
    .filter((s) => s.campusId === selectedCampusId)
    .sort((a, b) => a.startHour - b.startHour);

  const campusBatches = (ecosystem.deliveryBatches || []).filter(
    (b) => b.campusId === selectedCampusId
  );

  const isSlotUnavailable = (slot: { isAvailable: boolean; expiresAt?: string }) =>
    !slot.isAvailable || (Boolean(slot.expiresAt) && new Date(slot.expiresAt!).getTime() <= nowMs);

  useEffect(() => {
    const firstValid = campusSlots.find((s) => !isSlotUnavailable(s));
    if (!selectedSlotId || !campusSlots.some((s) => s.id === selectedSlotId && !isSlotUnavailable(s))) {
      setSelectedSlotId(firstValid?.id || '');
    }
  }, [selectedCampusId, campusSlots.length]);

  const qLower = craveSearch.trim().toLowerCase();
  const campusCravings = ecosystem.cravings.filter(
    (c) =>
      c.campusId === selectedCampusId &&
      (!qLower || c.dishName.toLowerCase().includes(qLower) || c.category.toLowerCase().includes(qLower))
  );
  const campusDrops = ecosystem.foodDrops.filter((d) => {
    if (d.campusId !== selectedCampusId) return false;
    if (statusFilter !== 'ALL' && d.status !== statusFilter) return false;
    if (qLower && !d.dishName.toLowerCase().includes(qLower) && !d.restaurantName.toLowerCase().includes(qLower)) {
      return false;
    }
    return true;
  });

  const myJoinedCravings = ecosystem.cravings.filter(
    (c) => c.creatorId === currentUser.id || c.participants.some((p) => p.userId === currentUser.id)
  );
  const compatibleMatches =
    showPostForm && dishName.trim().length >= 3
      ? findCompatibleCravings(dishName, preferredTime, maxBudget)
      : [];
  const myConfirmedDrops = ecosystem.foodDrops.filter((d) =>
    d.confirmations.some((cf) => cf.userId === currentUser.id)
  );

  const focusedDrop = dropId ? ecosystem.foodDrops.find((d) => d.id === dropId) : null;
  const focusedCraving = cravingId ? ecosystem.cravings.find((c) => c.id === cravingId) : null;

  const handlePostCraving = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dishName.trim()) return;
    const created = await createCraving({
      dishName: dishName.trim(),
      category,
      maxBudget: Number(maxBudget),
      preferredTime,
    });
    if (created) {
      setDishName('');
      setShowPostForm(false);
    }
  };

  const openConfirmModal = (drop: FoodDrop) => {
    setConfirmingDrop(drop);
    setConfirmQty(1);
    setPaymentMethod('UPI_DEMO');
  };

  const handleConfirmEscrowSubmit = async () => {
    if (!confirmingDrop || submittingConfirm) return;
    setSubmittingConfirm(true);
    try {
      const ok = await confirmFoodDropOrder(
        confirmingDrop.id,
        confirmQty,
        paymentMethod,
        selectedSlotId || undefined
      );
      if (ok) {
        setConfirmingDrop(null);
      }
    } finally {
      setSubmittingConfirm(false);
    }
  };

  const renderEscrowModal = () => {
    if (!confirmingDrop) return null;
    const baseDeliveryFee = pricing.regularDeliveryFee || 40;
    const itemSubtotal = confirmingDrop.offerPrice * confirmQty;
    const dropBatches = (ecosystem.deliveryBatches || []).filter(
      (b) => b.campusId === confirmingDrop.campusId
    );
    const slotSplit = selectedSlotId
      ? previewSlotSplitPricing({
          slotId: selectedSlotId,
          campusBatches: dropBatches,
          baseFee: baseDeliveryFee,
        })
      : {
          openBatch: null,
          existingStudents: 0,
          projectedStudents: 1,
          alreadyInOpenBatch: false,
          deliveryFee: baseDeliveryFee,
          savings: 0,
        };
    const deliveryFee = slotSplit.deliveryFee;
    const total = itemSubtotal + deliveryFee;
    const willActivate = confirmingDrop.confirmedCount + confirmQty >= confirmingDrop.minOrders;
    const maxRemaining = confirmingDrop.maxQuantity
      ? Math.max(1, confirmingDrop.maxQuantity - confirmingDrop.confirmedCount)
      : 4;
    const dropSlots = (ecosystem.deliverySlots || [])
      .filter((s) => s.campusId === confirmingDrop.campusId)
      .sort((a, b) => a.startHour - b.startHour);

    return (
      <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
        <div className="bg-white rounded-[26px] max-w-md w-full p-6 sm:p-7 shadow-2xl space-y-5 border border-black/10">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#FC4C02]">
              Simulated Escrow Hold · {confirmingDrop.restaurantName}
            </p>
            <h3 className="font-display text-xl font-extrabold text-[#242424] mt-1">
              {confirmingDrop.dishName}
            </h3>
            <p className="text-xs text-[#686868] mt-1">
              Pickup: {confirmingDrop.pickupPoint}
            </p>
          </div>

          <div className="flex items-center justify-between bg-[#FFF8F4] p-4 rounded-2xl">
            <div>
              <p className="text-xs font-bold text-[#242424]">Quantity</p>
              <p className="text-xs text-[#686868] tabular-nums">₹{confirmingDrop.offerPrice} per plate</p>
            </div>
            <div className="inline-flex items-center gap-3 bg-white border border-black/10 rounded-xl px-3 py-1.5 text-sm font-bold tabular-nums">
              <button
                type="button"
                onClick={() => setConfirmQty((q) => Math.max(1, q - 1))}
                className="cursor-pointer"
              >
                <Minus size={14} />
              </button>
              <span>{confirmQty}</span>
              <button
                type="button"
                onClick={() => setConfirmQty((q) => Math.min(4, maxRemaining, q + 1))}
                className="cursor-pointer"
              >
                <Plus size={14} />
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold text-[#686868]">Smart Delivery Slot (Auto-Batch Max 10)</p>
            <div className="grid grid-cols-2 gap-2">
              {dropSlots.map((slot) => {
                const disabled = isSlotUnavailable(slot);
                const selected = selectedSlotId === slot.id;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => setSelectedSlotId(slot.id)}
                    className={`p-2.5 rounded-xl border text-left text-xs transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      selected
                        ? 'bg-[#FFF0E8] border-[#FC4C02] text-[#FC4C02] font-bold'
                        : 'bg-[#FFF8F4] border-black/8 text-[#242424]'
                    }`}
                  >
                    <p className="font-bold">{slot.label}</p>
                    <p className="text-[11px] text-[#686868] tabular-nums">
                      {disabled ? 'Unavailable / Expired' : `${slot.confirmedOrdersCount} confirmed orders`}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

            <div className="bg-[#FFF8F4] rounded-2xl p-3.5 text-xs space-y-1.5 border border-black/5 tabular-nums">
              <div className="flex justify-between text-[#686868]">
                <span>Item Subtotal</span>
                <span>₹{itemSubtotal}</span>
              </div>
              <div className="flex justify-between text-[#686868]">
                <span>Base Delivery Charge</span>
                <span className={deliveryFee < baseDeliveryFee ? 'line-through' : ''}>
                  ₹{baseDeliveryFee}
                </span>
              </div>
              <div className="flex justify-between text-[#242424] font-semibold">
                <span>
                  {slotSplit.alreadyInOpenBatch
                    ? 'Slot Delivery Fee (Already in batch)'
                    : slotSplit.projectedStudents > 1
                      ? `Split Delivery Charge (÷ ${slotSplit.projectedStudents} students)`
                      : 'Delivery Charge (1 student in slot)'}
                </span>
                <span>₹{deliveryFee}</span>
              </div>
              {slotSplit.savings > 0 && (
                <div className="flex justify-between text-[#16A36A] font-bold">
                  <span>Slot Split Savings</span>
                  <span>₹{slotSplit.savings}</span>
                </div>
              )}
              <p className="text-[10px] text-[#686868] pt-1 border-t border-black/5">
                {pricingLabel} · ₹{baseDeliveryFee} splits equally when other students join this slot.
              </p>
            </div>

          <div className="space-y-2">
            <p className="text-xs font-bold text-[#686868]">Simulated Escrow Method</p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPaymentMethod('UPI_DEMO')}
                className={`p-3 rounded-xl border text-left text-xs font-bold flex items-center gap-2 cursor-pointer ${paymentMethod === 'UPI_DEMO'
                    ? 'bg-[#FFF0E8] border-[#FC4C02] text-[#FC4C02]'
                    : 'bg-[#FFF8F4] border-black/8 text-[#242424]'
                  }`}
              >
                <Smartphone size={14} /> UPI Hold (Demo)
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('STUDENT_WALLET')}
                className={`p-3 rounded-xl border text-left text-xs font-bold flex items-center gap-2 cursor-pointer ${paymentMethod === 'STUDENT_WALLET'
                    ? 'bg-[#FFF0E8] border-[#FC4C02] text-[#FC4C02]'
                    : 'bg-[#FFF8F4] border-black/8 text-[#242424]'
                  }`}
              >
                <Wallet size={14} /> Student Wallet
              </button>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#ECFDF5] text-xs text-[#242424] leading-relaxed">
            {willActivate ? (
              <strong className="text-[#16A36A]">
                Your order reaches {confirmingDrop.confirmedCount + confirmQty}/{confirmingDrop.minOrders} and ACTIVATES the group deal immediately!
              </strong>
            ) : (
              <span>
                Your simulated hold of <strong>₹{total}</strong> activates once{' '}
                <strong>{confirmingDrop.minOrders}</strong> total orders confirm. Auto-refunds if threshold is missed.
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setConfirmingDrop(null)}
              className="flex-1 py-3 rounded-xl bg-black/5 text-xs font-bold text-[#242424] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submittingConfirm}
              onClick={() => void handleConfirmEscrowSubmit()}
              className="flex-1 py-3 rounded-xl bg-[#FC4C02] hover:bg-[#E9440A] text-white text-xs font-bold cursor-pointer tabular-nums disabled:opacity-60"
            >
              {submittingConfirm ? 'Confirming...' : `Hold ₹${total} & Confirm`}
            </button>
          </div>
        </div>
      </div>
    );
  };

  if (focusedCraving) {
    const joined = focusedCraving.participants.some((p) => p.userId === currentUser.id);
    const linkedDrop = focusedCraving.linkedDropId
      ? ecosystem.foodDrops.find((d) => d.id === focusedCraving.linkedDropId)
      : null;

    return (
      <div className="max-w-[880px] mx-auto px-4 sm:px-6 py-8 space-y-6">
        <button
          onClick={() => navigate('/campus-crave')}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#686868] hover:text-[#242424] cursor-pointer"
        >
          <ArrowLeft size={16} /> Back to Campus Crave
        </button>

        <div className="bg-white rounded-[26px] p-6 sm:p-8 border border-black/8 shadow-sm space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#FC4C02]">
                {focusedCraving.category} · {focusedCraving.status.replace('_', ' ')}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#242424] mt-1">
                {focusedCraving.dishName}
              </h1>
              <p className="text-xs text-[#686868] mt-1">
                Posted by {focusedCraving.creatorName} · Target window: {focusedCraving.preferredTime}
              </p>
            </div>
            <div className="text-right tabular-nums">
              <p className="text-xs text-[#686868]">Max Target Budget</p>
              <p className="text-2xl font-extrabold text-[#FC4C02]">₹{focusedCraving.maxBudget}</p>
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-[#FFF8F4] flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-white text-[#FC4C02] flex items-center justify-center shadow-xs">
                <Users size={20} />
              </div>
              <div>
                <p className="text-lg font-extrabold text-[#242424] tabular-nums">
                  {focusedCraving.interestedCount} students craving
                </p>
                <p className="text-xs text-[#686868]">
                  Non-binding demand signal — no charge until a restaurant drops an offer and you confirm.
                </p>
              </div>
            </div>

            {linkedDrop ? (
              <button
                onClick={() => navigate(`/campus-crave/${linkedDrop.id}`)}
                className="px-5 py-2.5 rounded-xl bg-[#16A36A] text-white text-xs font-bold cursor-pointer"
              >
                Offer Live · View Food Drop →
              </button>
            ) : (
              <button
                onClick={() => joinCraving(focusedCraving.id, 1)}
                disabled={joined}
                className="px-5 py-2.5 rounded-xl bg-[#FC4C02] hover:bg-[#E9440A] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {joined ? 'Joined Demand Pool' : '+ Join Craving Pool'}
              </button>
            )}
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold text-[#242424]">
              Participants ({focusedCraving.participants.length})
            </p>
            {focusedCraving.participants.length === 0 ? (
              <p className="text-xs text-[#686868]">Aggregated campus demand pool ({focusedCraving.interestedCount} students).</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {focusedCraving.participants.map((p, idx) => (
                  <div key={idx} className="px-3.5 py-2.5 rounded-xl bg-[#FFF8F4] flex justify-between text-xs">
                    <span className="font-semibold text-[#242424]">{p.userName.split(' ')[0]}</span>
                    <span className="font-bold text-[#FC4C02] tabular-nums">{p.quantity}x interest</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (focusedDrop) {
    const pct = Math.min(100, Math.round((focusedDrop.confirmedCount / focusedDrop.minOrders) * 100));
    const alreadyConfirmed = focusedDrop.confirmations.some((c) => c.userId === currentUser.id);
    const remaining = Math.max(0, focusedDrop.minOrders - focusedDrop.confirmedCount);
    const isPartner = currentUser.role === 'RESTAURANT_PARTNER' || currentUser.role === 'PLATFORM_ADMIN';

    const stageIdx =
      focusedDrop.status === 'COMPLETED'
        ? 3
        : focusedDrop.status === 'ACTIVATED'
          ? 2
          : 1;

    return (
      <div className="max-w-[880px] mx-auto px-4 sm:px-6 py-8 space-y-6">
        {renderEscrowModal()}
        <button
          onClick={() => navigate('/campus-crave')}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#686868] hover:text-[#242424] cursor-pointer"
        >
          <ArrowLeft size={16} /> Back to Campus Crave
        </button>

        <div className="bg-white rounded-[26px] p-6 sm:p-8 border border-black/8 shadow-sm space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#FC4C02]">
                {focusedDrop.restaurantName} · {focusedDrop.status.replace(/_/g, ' ')}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#242424] mt-1">
                {focusedDrop.dishName}
              </h1>
              <p className="text-sm text-[#686868] mt-1.5">{focusedDrop.description}</p>
            </div>
            <div className="text-right tabular-nums">
              <p className="text-3xl font-extrabold text-[#FC4C02]">₹{focusedDrop.offerPrice}</p>
              <p className="text-xs text-[#686868] line-through">Regular ₹{focusedDrop.originalPrice}</p>
            </div>
          </div>

          {/* 4-Stage End-to-End Lifecycle */}
          {focusedDrop.status !== 'CANCELLED_REFUNDED' && (
            <div className="grid grid-cols-4 gap-2 p-4 rounded-2xl bg-[#FFF8F4]">
              {['Demand Pooled', 'Offer Live', 'Deal Activated', 'Batch Completed'].map((label, idx) => (
                <div key={label} className="text-center">
                  <div
                    className={`h-1.5 rounded-full mb-1.5 ${stageIdx >= idx ? 'bg-[#16A36A]' : 'bg-black/10'
                      }`}
                  />
                  <span className={`text-[10px] font-bold ${stageIdx >= idx ? 'text-[#242424]' : 'text-[#686868]'}`}>
                    {label}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="bg-[#FFF8F4] rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-bold tabular-nums">
              <span>
                {focusedDrop.confirmedCount} / {focusedDrop.minOrders} confirmed orders
                {focusedDrop.maxQuantity ? ` · Max batch ${focusedDrop.maxQuantity}` : ''}
              </span>
              <span className="text-[#FC4C02] flex items-center gap-1.5 font-mono-num text-xs">
                <Clock size={14} />{' '}
                {focusedDrop.status === 'CANCELLED_REFUNDED'
                  ? 'Expired'
                  : focusedDrop.status === 'COMPLETED'
                    ? 'Fulfilled'
                    : `Ends in ${formatCountdown(focusedDrop.expiresAt, nowMs)}`}
              </span>
            </div>
            {focusedDrop.prepStage && focusedDrop.status !== 'CANCELLED_REFUNDED' && (
              <div className="flex items-center justify-between text-xs font-semibold text-[#242424] bg-white px-3.5 py-2 rounded-xl border border-black/5">
                <span>Kitchen Fulfilment Stage</span>
                <span className="text-[#16A36A] font-bold">
                  {focusedDrop.prepStage.replace(/_/g, ' ')}
                </span>
              </div>
            )}
            <div className="h-3 rounded-full bg-white overflow-hidden border border-black/5">
              <div
                className={`h-full rounded-full transition-all ${focusedDrop.status === 'ACTIVATED' || focusedDrop.status === 'COMPLETED'
                    ? 'bg-[#16A36A]'
                    : focusedDrop.status === 'CANCELLED_REFUNDED'
                      ? 'bg-red-500'
                      : 'bg-[#FC4C02]'
                  }`}
                style={{ width: `${pct}%` }}
              />
            </div>
            <p className="text-xs text-[#686868]">
              {focusedDrop.status === 'COMPLETED'
                ? 'Batch order completed & delivered to the campus pickup hub!'
                : focusedDrop.status === 'ACTIVATED'
                  ? 'Minimum confirmed order threshold reached! Deal is ACTIVE and queued for shared campus pickup.'
                  : focusedDrop.status === 'CANCELLED_REFUNDED'
                    ? 'This drop expired before reaching the minimum threshold. Simulated holds have been refunded and removed from Smart Budget.'
                    : `${remaining} more confirmed student orders needed to activate this group price.`}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-2xl bg-[#FFF8F4]">
              <p className="text-[#686868]">Fulfilment Option</p>
              <p className="font-bold text-sm text-[#242424] mt-1 flex items-center gap-1.5">
                <MapPin size={14} className="text-[#FC4C02]" /> {focusedDrop.pickupPoint}
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-[#FFF8F4]">
              <p className="text-[#686868]">Simulated Escrow &amp; Refund Policy</p>
              <p className="font-medium text-[#242424] mt-1">
                Only confirmed orders count. If minimum is missed before expiry, simulated payment holds auto-refund.
              </p>
            </div>
          </div>

          {/* Live Confirmation Ledger */}
          {focusedDrop.confirmations.length > 0 && (
            <div className="border-t border-black/8 pt-4 space-y-2">
              <p className="text-xs font-bold text-[#242424]">
                Confirmed Student Participants ({focusedDrop.confirmations.length} transactions)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {focusedDrop.confirmations.map((cf) => (
                  <div
                    key={cf.id}
                    className="px-3.5 py-2.5 rounded-xl bg-[#FFF8F4] flex items-center justify-between text-xs tabular-nums"
                  >
                    <span className="font-semibold text-[#242424]">
                      {cf.userName.split(' ')[0]} · {cf.quantity}x
                    </span>
                    <span className="font-bold text-[#16A36A]">
                      ₹{cf.totalAmount} · {cf.paymentStatus.replace('SIMULATED_', '')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              onClick={() => openConfirmModal(focusedDrop)}
              disabled={
                alreadyConfirmed ||
                focusedDrop.status === 'CANCELLED_REFUNDED' ||
                focusedDrop.status === 'COMPLETED'
              }
              className="px-6 py-3 rounded-xl bg-[#FC4C02] hover:bg-[#E9440A] text-white text-sm font-bold disabled:opacity-50 cursor-pointer"
            >
              {alreadyConfirmed
                ? 'Order Confirmed (Demo)'
                : `Confirm Order · ₹${focusedDrop.offerPrice}`}
            </button>
            {focusedDrop.status === 'OPEN' && (
              <button
                onClick={() => simulateExpireDrop(focusedDrop.id)}
                className="px-4 py-3 rounded-xl bg-black/5 hover:bg-black/10 text-xs font-bold text-[#242424] cursor-pointer"
              >
                Test Expiry Refund Rule
              </button>
            )}
            {isPartner && focusedDrop.status === 'ACTIVATED' && (
              <>
                {focusedDrop.prepStage !== 'READY_FOR_PICKUP' && (
                  <button
                    onClick={() => advanceFoodDropPrepStage(focusedDrop.id, 'READY_FOR_PICKUP')}
                    className="px-4 py-3 rounded-xl bg-[#242424] text-white text-xs font-bold cursor-pointer"
                  >
                    Mark Ready for Pickup
                  </button>
                )}
                <button
                  onClick={() => completeFoodDrop(focusedDrop.id)}
                  className="px-4 py-3 rounded-xl bg-[#16A36A] text-white text-xs font-bold cursor-pointer"
                >
                  Mark Batch Completed
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      {renderEscrowModal()}

      {/* Clean Page Header (Student View) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#242424]">
            Campus Crave · {selectedCampus.collegeName}
          </h1>
          <p className="text-sm text-[#686868] mt-1">
            Pool campus demand for shared food drops and equal slot delivery splitting.
          </p>
        </div>
        <button
          onClick={() => setShowPostForm((v) => !v)}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FC4C02] hover:bg-[#E9440A] text-white font-bold text-sm transition-colors cursor-pointer shrink-0"
        >
          <Plus size={17} /> Post a Craving
        </button>
      </div>

      {/* Quick Hackathon Demo Account Switcher Bar */}
      {isDemoModeEnabled && (
        <div className="bg-white rounded-[22px] p-4 sm:p-5 border border-black/5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-[#242424] flex items-center gap-1.5">
              <Sparkles size={14} className="text-[#FC4C02]" /> Live Multi-Student Demo Switcher (Active: {currentUser.name})
            </p>
            <p className="text-xs text-[#686868]">
              Switch between Student A, B, C and Restaurant Partner to test posting, joining, launching a Food Drop, and reaching min threshold!
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {['stu-a', 'stu-b', 'stu-c', 'rest-partner-1'].map((uid) => {
              const u = demoAccounts.find((x) => x.id === uid);
              if (!u) return null;
              return (
                <button
                  key={u.id}
                  onClick={() => switchDemoUser(u.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${currentUser.id === u.id
                      ? 'bg-[#FC4C02] text-white'
                      : 'bg-[#FFF8F4] text-[#242424] hover:bg-[#FFF0E8]'
                    }`}
                >
                  {u.role === 'RESTAURANT_PARTNER' ? 'Restaurant Partner' : u.name.split(' ')[0]}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Smart Delivery Slots & Automatic Batch Aggregation Board */}
      <div className="bg-white rounded-[24px] p-5 sm:p-6 border border-black/8 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#FC4C02]">
              Smart Delivery Slots · Auto-Batching (Max 10 Orders / Batch)
            </p>
            <h2 className="font-display text-lg font-extrabold text-[#242424] mt-0.5">
              Lunch Window Batch Coordination — {selectedCampus.collegeName}
            </h2>
            <p className="text-xs text-[#686868] mt-0.5">
              Base delivery charge <strong className="text-[#242424]">₹{pricing.regularDeliveryFee}</strong> splits equally among students in the same campus &amp; slot (max 10/batch) · e.g. 2 students = ₹20 each, 4 students = ₹10 each · {pricingLabel}.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/cart')}
            className="shrink-0 px-4 py-2.5 rounded-xl bg-[#FFF0E8] hover:bg-[#FC4C02] text-[#FC4C02] hover:text-white text-xs font-bold transition-colors cursor-pointer"
          >
            Schedule Smart Delivery →
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {campusSlots.map((slot) => {
            const disabled = isSlotUnavailable(slot);
            const slotBatches = campusBatches
              .filter((b) => b.deliverySlotId === slot.id)
              .sort((a, b) => b.batchNumber - a.batchNumber);
            const slotPreview = previewSlotSplitPricing({
              slotId: slot.id,
              campusBatches,
              baseFee: pricing.regularDeliveryFee || 40,
            });
            const activeBatch = slotPreview.openBatch || slotBatches[0];
            const remainingCap = activeBatch
              ? Math.max(0, activeBatch.maxCapacity - activeBatch.orderCount)
              : 10;

            return (
              <div
                key={slot.id}
                className={`p-4 rounded-2xl border ${
                  disabled
                    ? 'bg-black/[0.03] border-black/8 opacity-65'
                    : 'bg-[#FFF8F4] border-[#FC4C02]/15'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm text-[#242424]">{slot.label}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      disabled
                        ? 'bg-red-50 text-red-600'
                        : 'bg-[#ECFDF5] text-[#16A36A]'
                    }`}
                  >
                    {disabled ? 'CLOSED' : 'OPEN'}
                  </span>
                </div>
                <p className="text-xs font-bold text-[#FC4C02] mt-2 tabular-nums">
                  {slot.confirmedOrdersCount} confirmed orders ·{' '}
                  {slotPreview.alreadyInOpenBatch
                    ? 'Joined'
                    : `Join at ₹${slotPreview.deliveryFee}`}
                </p>
                <p className="text-[11px] text-[#686868] mt-1 tabular-nums">
                  {activeBatch
                    ? `Batch #${activeBatch.batchNumber} (${activeBatch.orderCount}/${activeBatch.maxCapacity}) · ${remainingCap} spots left`
                    : `Batch #1 ready (0/10 · ₹${pricing.regularDeliveryFee} solo / ₹20 for 2)`}
                </p>
                {slotBatches.length > 1 && (
                  <p className="text-[10px] font-semibold text-[#16A36A] mt-0.5">
                    {slotBatches.length} coordinated batches active
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Post a Craving Form */}
      {showPostForm && (
        <form
          onSubmit={handlePostCraving}
          className="bg-white rounded-[24px] p-6 border border-[#FC4C02]/30 shadow-sm space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-[#242424]">
            Post a New Craving for {selectedCampus.collegeName}
          </h2>
          {compatibleMatches.length > 0 && (
            <div className="p-4 rounded-2xl bg-[#FFF8F4] border border-[#FC4C02]/25 space-y-2">
              <p className="text-xs font-bold text-[#FC4C02]">
                Similar active craving pool found on your campus — join instead of splitting demand!
              </p>
              <div className="flex flex-wrap gap-2">
                {compatibleMatches.slice(0, 3).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      joinCraving(m.id, 1);
                      setShowPostForm(false);
                      setDishName('');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white border border-black/10 text-xs font-bold text-[#242424] hover:border-[#FC4C02] cursor-pointer"
                  >
                    Join &ldquo;{m.dishName}&rdquo; ({m.interestedCount} craving · ≤ ₹{m.maxBudget})
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#686868] mb-1">What are you craving?</label>
              <input
                type="text"
                required
                value={dishName}
                onChange={(e) => setDishName(e.target.value)}
                placeholder="e.g. Chicken biryani under ₹120"
                className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm focus:outline-none focus:border-[#FC4C02]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#686868] mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm bg-white focus:outline-none"
              >
                <option value="Biryani">Biryani</option>
                <option value="Dosa & Idli">Dosa &amp; Idli</option>
                <option value="Momos">Momos</option>
                <option value="Parotta & Meals">Parotta &amp; Meals</option>
                <option value="Fried Rice & Noodles">Fried Rice &amp; Noodles</option>
                <option value="Burgers & Sandwiches">Burgers &amp; Sandwiches</option>
                <option value="Pizza">Pizza</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#686868] mb-1">Max Budget (₹)</label>
              <input
                type="number"
                min={30}
                max={500}
                value={maxBudget}
                onChange={(e) => setMaxBudget(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm tabular-nums focus:outline-none"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#686868]">Preferred Time:</span>
              <input
                type="text"
                value={preferredTime}
                onChange={(e) => setPreferredTime(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-black/15 text-xs font-semibold"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowPostForm(false)}
                className="px-4 py-2 rounded-xl bg-black/5 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#FC4C02] text-white text-xs font-bold cursor-pointer"
              >
                Launch Craving Pool
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Tabs + Search/Status Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-black/8 pb-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setTab('FEED')}
            className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer ${tab === 'FEED' ? 'bg-[#FC4C02] text-white' : 'text-[#686868] hover:text-[#242424]'
              }`}
          >
            Campus Demand &amp; Live Drops
          </button>
          <button
            onClick={() => setTab('MY_CRAVINGS')}
            className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer ${tab === 'MY_CRAVINGS' ? 'bg-[#FC4C02] text-white' : 'text-[#686868] hover:text-[#242424]'
              }`}
          >
            My Cravings &amp; Confirmations ({myJoinedCravings.length + myConfirmedDrops.length})
          </button>
        </div>

        {tab === 'FEED' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-black/10">
              <Search size={14} className="text-[#686868]" />
              <input
                type="text"
                value={craveSearch}
                onChange={(e) => setCraveSearch(e.target.value)}
                placeholder="Filter cravings or drops..."
                className="text-xs bg-transparent focus:outline-none w-40"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="px-3 py-1.5 rounded-xl bg-white border border-black/10 text-xs font-semibold cursor-pointer"
            >
              <option value="ALL">All Drop Statuses</option>
              <option value="OPEN">Gathering Orders</option>
              <option value="ACTIVATED">Activated Deals</option>
              <option value="CANCELLED_REFUNDED">Expired / Refunded</option>
            </select>
          </div>
        )}
      </div>

      {tab === 'FEED' ? (
        <div className="space-y-10">
          {/* Live Restaurant Food Drops */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-display text-xl font-bold text-[#242424]">
                  Active Restaurant Food Drops ({campusDrops.length})
                </h2>
                <p className="text-xs text-[#686868]">
                  Only confirmed orders count toward the restaurant&apos;s minimum threshold.
                </p>
              </div>
            </div>

            {campusDrops.length === 0 ? (
              <div className="bg-white rounded-[22px] p-8 border border-black/5 text-center">
                <p className="font-bold text-sm">No matching Food Drops for {selectedCampus.collegeName}</p>
                <p className="text-xs text-[#686868] mt-1">
                  Join a craving below or switch to Restaurant Partner to create a Food Drop!
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {campusDrops.map((drop) => {
                  const pct = Math.min(100, Math.round((drop.confirmedCount / drop.minOrders) * 100));
                  const hasConfirmed = drop.confirmations.some((c) => c.userId === currentUser.id);
                  const isCancelled = drop.status === 'CANCELLED_REFUNDED';
                  const isActivated = drop.status === 'ACTIVATED' || drop.status === 'COMPLETED';

                  return (
                    <div
                      key={drop.id}
                      className="bg-white rounded-[24px] p-6 border border-black/8 shadow-sm flex flex-col justify-between space-y-5"
                    >
                      <div>
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span
                            className={`inline-flex items-center gap-1 ${isActivated
                                ? 'text-[#16A36A]'
                                : isCancelled
                                  ? 'text-red-600'
                                  : 'text-[#FC4C02]'
                              }`}
                          >
                            {isActivated ? (
                              <CheckCircle2 size={14} />
                            ) : isCancelled ? (
                              <ShieldAlert size={14} />
                            ) : (
                              <Flame size={14} />
                            )}
                            {drop.status === 'COMPLETED'
                              ? 'COMPLETED'
                              : isActivated
                                ? 'DEAL ACTIVATED'
                                : isCancelled
                                  ? 'CANCELLED · REFUNDED (DEMO)'
                                  : 'GATHERING CONFIRMED ORDERS'}
                          </span>
                          <span className="font-mono-num text-[#686868]">
                            {isCancelled ? 'Expired' : formatCountdown(drop.expiresAt, nowMs)}
                          </span>
                        </div>

                        <h3
                          onClick={() => navigate(`/campus-crave/${drop.id}`)}
                          className="font-display text-xl font-extrabold text-[#242424] mt-2 hover:text-[#FC4C02] cursor-pointer"
                        >
                          {drop.dishName}
                        </h3>
                        <p className="text-xs text-[#686868] mt-0.5">
                          {drop.restaurantName} · {drop.pickupPoint}
                          {drop.prepStage && drop.status !== 'CANCELLED_REFUNDED' ? ` · ${drop.prepStage.replace(/_/g, ' ')}` : ''}
                        </p>
                        <p className="text-sm text-[#686868] mt-2 leading-relaxed">{drop.description}</p>
                      </div>

                      <div className="bg-[#FFF8F4] rounded-2xl p-4 space-y-2.5">
                        <div className="flex items-baseline justify-between tabular-nums">
                          <div>
                            <span className="text-2xl font-extrabold text-[#FC4C02]">₹{drop.offerPrice}</span>
                            <span className="text-xs text-[#686868] line-through ml-2">₹{drop.originalPrice}</span>
                          </div>
                          <span className="text-xs font-bold text-[#242424]">
                            {drop.confirmedCount} / {drop.minOrders} confirmed ({pct}%)
                          </span>
                        </div>
                        <div className="h-2.5 rounded-full bg-white overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${isActivated ? 'bg-[#16A36A]' : isCancelled ? 'bg-red-500' : 'bg-[#FC4C02]'
                              }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <button
                          onClick={() => openConfirmModal(drop)}
                          disabled={
                            hasConfirmed ||
                            isCancelled ||
                            drop.status === 'COMPLETED' ||
                            Boolean(drop.maxQuantity && drop.confirmedCount >= drop.maxQuantity)
                          }
                          className="px-5 py-2.5 rounded-xl bg-[#FC4C02] hover:bg-[#E9440A] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                        >
                          {hasConfirmed
                            ? 'Confirmed (Simulated Hold)'
                            : drop.maxQuantity && drop.confirmedCount >= drop.maxQuantity
                              ? 'Batch Full'
                              : `Confirm Order · ₹${drop.offerPrice}`}
                        </button>
                        <div className="flex items-center gap-3">
                          {drop.status === 'OPEN' && (
                            <button
                              onClick={() => simulateExpireDrop(drop.id)}
                              className="text-xs font-semibold text-[#686868] hover:text-[#242424] cursor-pointer"
                            >
                              Simulate Expiry Refund
                            </button>
                          )}
                          <button
                            onClick={() => navigate(`/campus-crave/${drop.id}`)}
                            className="text-xs font-bold text-[#FC4C02] hover:underline cursor-pointer"
                          >
                            Details →
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Aggregated Campus Cravings Feed */}
          <div>
            <h2 className="font-display text-xl font-bold text-[#242424] mb-1">
              Open Campus Demand Pools ({campusCravings.length})
            </h2>
            <p className="text-xs text-[#686868] mb-4">
              Interested students do not count as confirmed purchases until a restaurant drops an offer and students confirm.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {campusCravings.map((craving) => {
                const joined = craving.participants.some((p) => p.userId === currentUser.id);
                return (
                  <div
                    key={craving.id}
                    className="bg-white rounded-[22px] p-5 border border-black/5 shadow-sm flex flex-col justify-between space-y-4"
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-[#FC4C02]">{craving.category}</span>
                        <span className="text-[#686868]">{craving.preferredTime}</span>
                      </div>
                      <h3
                        onClick={() => navigate(`/cravings/${craving.id}`)}
                        className="font-bold text-lg text-[#242424] mt-1.5 hover:text-[#FC4C02] cursor-pointer"
                      >
                        {craving.dishName}
                      </h3>
                      <p className="text-xs text-[#686868] mt-1">
                        Posted by {craving.creatorName} · Max budget ₹{craving.maxBudget}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-black/5 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#242424] tabular-nums">
                        <Users size={15} className="text-[#FC4C02]" />
                        {craving.interestedCount} students craving
                      </span>

                      {craving.linkedDropId ? (
                        <button
                          onClick={() => navigate(`/campus-crave/${craving.linkedDropId}`)}
                          className="px-3.5 py-2 rounded-xl bg-[#ECFDF5] text-[#16A36A] text-xs font-bold cursor-pointer"
                        >
                          View Live Drop →
                        </button>
                      ) : joined ? (
                        <div className="flex items-center gap-2">
                          <span className="px-3 py-1.5 rounded-xl bg-[#ECFDF5] text-[#16A36A] text-xs font-bold">
                            Joined Pool
                          </span>
                          {!(craving.creatorId === currentUser.id && craving.participants.length <= 1) && (
                            <button
                              onClick={() => void leaveCraving(craving.id)}
                              className="px-3 py-1.5 rounded-xl bg-black/5 hover:bg-red-50 hover:text-red-600 text-xs font-bold cursor-pointer transition-colors"
                            >
                              Leave
                            </button>
                          )}
                        </div>
                      ) : (
                        <button
                          onClick={() => joinCraving(craving.id, 1)}
                          className="px-4 py-2 rounded-xl bg-[#FFF0E8] hover:bg-[#FC4C02] text-[#FC4C02] hover:text-white text-xs font-bold transition-colors cursor-pointer"
                        >
                          Join Craving
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-[24px] p-6 border border-black/5 shadow-sm space-y-4">
            <h2 className="font-display text-lg font-bold">Cravings You Joined ({myJoinedCravings.length})</h2>
            {myJoinedCravings.length === 0 ? (
              <p className="text-sm text-[#686868]">You haven&apos;t posted or joined a craving yet.</p>
            ) : (
              myJoinedCravings.map((c) => (
                <div key={c.id} className="p-4 rounded-2xl bg-[#FFF8F4] flex items-center justify-between">
                  <div>
                    <p className="font-bold text-sm">{c.dishName}</p>
                    <p className="text-xs text-[#686868] tabular-nums">
                      {c.interestedCount} students interested · {c.status.replace('_', ' ')}
                    </p>
                  </div>
                  {c.linkedDropId && (
                    <button
                      onClick={() => navigate(`/campus-crave/${c.linkedDropId}`)}
                      className="text-xs font-bold text-[#FC4C02] hover:underline cursor-pointer"
                    >
                      Open Drop →
                    </button>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="bg-white rounded-[24px] p-6 border border-black/5 shadow-sm space-y-4">
            <h2 className="font-display text-lg font-bold">
              Confirmed Food Drop Orders ({myConfirmedDrops.length})
            </h2>
            {myConfirmedDrops.length === 0 ? (
              <p className="text-sm text-[#686868]">No confirmed Food Drops yet.</p>
            ) : (
              myConfirmedDrops.map((d) => {
                const mine = d.confirmations.find((cf) => cf.userId === currentUser.id);
                return (
                  <div
                    key={d.id}
                    onClick={() => navigate(`/campus-crave/${d.id}`)}
                    className="p-4 rounded-2xl bg-[#FFF8F4] flex items-center justify-between cursor-pointer hover:bg-[#FFF0E8]"
                  >
                    <div>
                      <p className="font-bold text-sm">{d.dishName}</p>
                      <p className="text-xs text-[#686868]">
                        {d.status.replace(/_/g, ' ')} · {mine?.paymentStatus.replace(/_/g, ' ')}
                      </p>
                    </div>
                    <span className="font-extrabold text-sm text-[#FC4C02] tabular-nums">
                      ₹{mine?.totalAmount || d.offerPrice}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
