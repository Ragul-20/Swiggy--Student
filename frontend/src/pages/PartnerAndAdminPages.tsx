import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Flame,
  ImagePlus,
  Lock,
  Plus,
  ShieldCheck,
  Store,
  TicketPercent,
  Trash2,
  Users,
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
import { useApp } from '../context/AppContext.tsx';
import { uploadDishImage } from '../lib/api.ts';
import type { MenuItem, OrderStatus, UserRole } from '../types/swiggy.ts';

type PartnerSection = 'overview' | 'menu' | 'orders' | 'demand' | 'create-drop' | 'offers' | 'reviews';

const ALL_CATEGORIES: MenuItem['category'][] = [
  'Biryani',
  'Dosa & Idli',
  'Parotta & Meals',
  'Fried Rice & Noodles',
  'Burgers & Sandwiches',
  'Pizza',
  'Momos',
  'Snacks & Combos',
  'Juices & Beverages',
];

export const RestaurantPortalPage: React.FC<{ section?: PartnerSection }> = ({
  section = 'overview',
}) => {
  const {
    ecosystem,
    currentUser,
    selectedCampusId,
    selectedCampus,
    navigate,
    switchDemoUser,
    isDemoModeEnabled,
    pushToast,
    toggleMenuItemAvailability,
    updateMenuItemPrice,
    updateMenuItem,
    deleteMenuItem,
    addMenuItem,
    updateRestaurantProfile,
    updateOrderStatus,
    createFoodDrop,
    advanceFoodDropPrepStage,
    completeFoodDrop,
    simulateExpireDrop,
    createCoupon,
    replyFoodReview,
  } = useApp();

  const [selectedRestId, setSelectedRestId] = useState<string>(
    currentUser.restaurantId || ecosystem.restaurants[0].id
  );

  useEffect(() => {
    if (currentUser.restaurantId) {
      setSelectedRestId(currentUser.restaurantId);
    }
  }, [currentUser.id, currentUser.restaurantId]);

  const partnerRestaurant =
    ecosystem.restaurants.find((r) => r.id === selectedRestId) ||
    ecosystem.restaurants.find((r) => r.id === currentUser.restaurantId) ||
    ecosystem.restaurants[0];

  const canManagePartner =
    currentUser.role === 'PLATFORM_ADMIN' ||
    (currentUser.role === 'RESTAURANT_PARTNER' &&
      (!currentUser.restaurantId || currentUser.restaurantId === partnerRestaurant.id));

  const myMenu = ecosystem.menuItems.filter((m) => m.restaurantId === partnerRestaurant.id);
  const myOrders = ecosystem.orders.filter((o) => o.restaurantId === partnerRestaurant.id);
  const campusCravings = ecosystem.cravings.filter((c) => c.campusId === selectedCampusId);
  const myDrops = ecosystem.foodDrops.filter((d) => d.restaurantId === partnerRestaurant.id);
  const myCoupons = ecosystem.coupons.filter((c) =>
    c.eligibleRestaurantIds.includes(partnerRestaurant.id)
  );

  // Create Food Drop state
  const [linkedCravingId, setLinkedCravingId] = useState<string>('');
  const [dropDish, setDropDish] = useState('Student Chicken Biryani Drop');
  const [dropDesc, setDropDesc] = useState(
    'Special Campus Crave group deal! Unlocks once minimum confirmed student orders are reached.'
  );
  const [offerPrice, setOfferPrice] = useState(110);
  const [originalPrice, setOriginalPrice] = useState(165);
  const [minOrders, setMinOrders] = useState(3);
  const [maxQuantity, setMaxQuantity] = useState(40);
  const [expiresInHours, setExpiresInHours] = useState(4);
  const [fulfilmentType, setFulfilmentType] = useState<'SHARED_PICKUP' | 'HOSTEL_DROP'>('SHARED_PICKUP');
  const [pickupPoint, setPickupPoint] = useState(
    selectedCampus.pickupHubs[0] || 'Gajendra Circle Hub'
  );

  useEffect(() => {
    setPickupPoint(selectedCampus.pickupHubs[0] || 'Gajendra Circle Hub');
  }, [selectedCampusId, selectedCampus.pickupHubs]);

  // Kitchen Profile quick editor state
  const [profileTagline, setProfileTagline] = useState(partnerRestaurant.tagline);
  const [profileBadge, setProfileBadge] = useState(partnerRestaurant.studentOfferBadge);
  const [profilePickup, setProfilePickup] = useState(partnerRestaurant.pickupEstimate);
  const [profileHours, setProfileHours] = useState(partnerRestaurant.operatingHours || '10:00 AM – 11:00 PM');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    setProfileTagline(partnerRestaurant.tagline);
    setProfileBadge(partnerRestaurant.studentOfferBadge);
    setProfilePickup(partnerRestaurant.pickupEstimate);
    setProfileHours(partnerRestaurant.operatingHours || '10:00 AM – 11:00 PM');
  }, [
    partnerRestaurant.id,
    partnerRestaurant.tagline,
    partnerRestaurant.studentOfferBadge,
    partnerRestaurant.pickupEstimate,
    partnerRestaurant.operatingHours,
  ]);

  // Add / Edit menu item state
  const [newItemName, setNewItemName] = useState('');
  const [newItemDesc, setNewItemDesc] = useState('Freshly prepared student portion item.');
  const [newItemPrice, setNewItemPrice] = useState(89);
  const [newItemCat, setNewItemCat] = useState<MenuItem['category']>('Biryani');
  const [newItemVeg, setNewItemVeg] = useState(true);
  const [newItemImage, setNewItemImage] = useState<string>('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editPrice, setEditPrice] = useState(0);

  // Create Offer / Coupon state
  const [cpCode, setCpCode] = useState('');
  const [cpTitle, setCpTitle] = useState('');
  const [cpType, setCpType] = useState<'FLAT' | 'PERCENT'>('FLAT');
  const [cpVal, setCpVal] = useState(25);
  const [cpMin, setCpMin] = useState(99);
  const [cpLimit, setCpLimit] = useState(20);

  const estimatedSales = useMemo(
    () =>
      myOrders
        .filter((o) => o.status !== 'CANCELLED')
        .reduce((s, o) => s + o.totalAmount, 0),
    [myOrders]
  );

  const confirmedCampusOrders = myDrops
    .filter((d) => d.status !== 'CANCELLED_REFUNDED')
    .reduce((s, d) => s + d.confirmedCount, 0);

  const todayOrdersCount = useMemo(() => {
    const todayPrefix = new Date().toISOString().slice(0, 10);
    return myOrders.filter((o) => o.createdAt.startsWith(todayPrefix)).length || myOrders.filter((o) => o.status !== 'CANCELLED').length;
  }, [myOrders]);

  const pendingOrdersCount = useMemo(
    () => myOrders.filter((o) => o.status === 'PLACED' || o.status === 'PREPARING').length,
    [myOrders]
  );

  const popularDishes = useMemo(() => {
    const counts: Record<string, { name: string; qty: number; revenue: number }> = {};
    myOrders
      .filter((o) => o.status !== 'CANCELLED')
      .forEach((o) => {
        o.items.forEach((it) => {
          const prev = counts[it.name] || { name: it.name, qty: 0, revenue: 0 };
          counts[it.name] = {
            name: it.name,
            qty: prev.qty + it.quantity,
            revenue: prev.revenue + it.price * it.quantity,
          };
        });
      });
    return Object.values(counts)
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 4);
  }, [myOrders]);

  const demandChartData = campusCravings.map((c) => ({
    name: c.dishName.slice(0, 18),
    interested: c.interestedCount,
  }));

  const handleLaunchDrop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManagePartner) {
      pushToast('Switch to Restaurant Partner role to publish Food Drops.', 'error');
      return;
    }
    const created = await createFoodDrop({
      cravingId: linkedCravingId || undefined,
      restaurantId: partnerRestaurant.id,
      dishName: dropDish,
      description: dropDesc,
      offerPrice: Number(offerPrice),
      originalPrice: Number(originalPrice),
      minOrders: Number(minOrders),
      maxQuantity: Number(maxQuantity),
      fulfilmentType,
      pickupPoint,
      expiresInHours: Number(expiresInHours),
    });
    if (created) {
      navigate('/restaurant/offers');
    }
  };

  const handleAddMenuItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManagePartner) {
      pushToast('Switch to Restaurant Partner role to modify menus.', 'error');
      return;
    }
    if (!newItemName.trim()) return;
    addMenuItem({
      restaurantId: partnerRestaurant.id,
      name: newItemName.trim(),
      description: newItemDesc.trim() || 'Freshly prepared student portion item.',
      category: newItemCat,
      price: Number(newItemPrice),
      originalPrice: Number(newItemPrice) + 30,
      isVeg: newItemVeg,
      isAvailable: true,
      isBestRated: false,
      isLateNight: true,
      isCombo: false,
      rating: 4.5,
      prepMinutes: 12,
      calories: 420,
      imageUrl: newItemImage || undefined,
    });
    setNewItemName('');
    setNewItemImage('');
  };

  const handleDishImageUpload = async (e: React.ChangeEvent<HTMLInputElement>, existingItemId?: string) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const url = await uploadDishImage(file, partnerRestaurant.id);
      if (existingItemId) {
        updateMenuItem(existingItemId, { imageUrl: url });
        pushToast('Dish image uploaded & saved!', 'success');
      } else {
        setNewItemImage(url);
        pushToast('Dish photo ready for new item!', 'success');
      }
    } catch {
      pushToast('Could not process image upload.', 'error');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSaveEditItem = (itemId: string) => {
    if (!editName.trim()) return;
    updateMenuItem(itemId, { name: editName.trim(), price: Number(editPrice) });
    setEditingItemId(null);
  };

  const handleCreateOffer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManagePartner) {
      pushToast('Switch to Restaurant Partner role to publish coupons.', 'error');
      return;
    }
    if (!cpCode.trim() || !cpTitle.trim()) return;
    createCoupon({
      code: cpCode.trim().toUpperCase(),
      title: cpTitle.trim(),
      description: `Valid exclusively at ${partnerRestaurant.name} on orders above ₹${cpMin}.`,
      discountType: cpType,
      discountValue: Number(cpVal),
      minOrderAmount: Number(cpMin),
      maxDiscount: cpType === 'FLAT' ? Number(cpVal) : 60,
      redemptionLimit: Number(cpLimit),
      eligibleRestaurantIds: [partnerRestaurant.id],
      expiresAt: '2026-12-31',
      studentPassOnly: false,
    });
    setCpCode('');
    setCpTitle('');
  };

  const navTabs: { id: PartnerSection; label: string; path: string }[] = [
    { id: 'overview', label: 'Overview', path: '/restaurant/dashboard' },
    { id: 'demand', label: 'Campus Demand', path: '/restaurant/campus-demand' },
    { id: 'create-drop', label: 'Create Food Drop', path: '/restaurant/create-drop' },
    { id: 'offers', label: 'Offers & Drops', path: '/restaurant/offers' },
    { id: 'menu', label: 'Menu Management', path: '/restaurant/menu' },
    { id: 'orders', label: 'Order Management', path: '/restaurant/orders' },
    { id: 'reviews', label: 'Customer Reviews', path: '/restaurant/reviews' },
  ];

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="bg-white rounded-[26px] p-6 border border-black/8 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#FC4C02]">
            Restaurant Partner Portal · Live Ecosystem Sync
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#242424] mt-1">
            {partnerRestaurant.name}
          </h1>
          <p className="text-xs text-[#686868] mt-1">
            Privacy Guard: You see aggregated campus demand counts only — never individual student emails or private details.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select Restaurant Kitchen"
            value={partnerRestaurant.id}
            onChange={(e) => setSelectedRestId(e.target.value)}
            className="px-3 py-2 rounded-xl border border-black/15 text-xs font-bold bg-[#FFF8F4] cursor-pointer"
          >
            {ecosystem.restaurants.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
          {isDemoModeEnabled && currentUser.role !== 'RESTAURANT_PARTNER' && (
            <button
              onClick={() => switchDemoUser('rest-partner-1')}
              className="px-4 py-2 rounded-xl bg-[#FFF0E8] text-[#FC4C02] text-xs font-bold cursor-pointer"
            >
              Switch to Partner Role
            </button>
          )}
          <button
            onClick={() => navigate('/restaurant/create-drop')}
            className="px-4 py-2 rounded-xl bg-[#FC4C02] text-white text-xs font-bold cursor-pointer"
          >
            + Launch Food Drop
          </button>
        </div>
      </div>

      {/* Sub-navigation */}
      {!canManagePartner && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-semibold text-amber-900 flex items-center gap-2">
            <Lock size={14} className="shrink-0" />
            Viewing Partner Portal as <strong>{currentUser.role.replace('_', ' ')}</strong>. Sign in as a Restaurant Partner to edit menus, manage orders, or publish drops.
          </p>
          {isDemoModeEnabled && (
            <button
              onClick={() => switchDemoUser('rest-partner-1')}
              className="px-3.5 py-1.5 rounded-xl bg-[#FC4C02] text-white text-xs font-bold cursor-pointer"
            >
              Unlock Partner Actions
            </button>
          )}
        </div>
      )}

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {navTabs.map((t) => (
          <button
            key={t.id}
            onClick={() => navigate(t.path)}
            className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
              section === t.id
                ? 'bg-[#242424] text-white'
                : 'bg-white text-[#686868] border border-black/8 hover:text-[#242424]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {section === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
            <div className="bg-white rounded-[22px] p-5 border border-black/5 shadow-sm">
              <p className="text-xs text-[#686868]">Today&apos;s Active Orders</p>
              <p className="text-2xl font-extrabold text-[#242424] mt-1">{todayOrdersCount}</p>
            </div>
            <div className="bg-white rounded-[22px] p-5 border border-black/5 shadow-sm">
              <p className="text-xs text-[#686868]">Pending / Preparing</p>
              <p className="text-2xl font-extrabold text-[#FC4C02] mt-1">{pendingOrdersCount}</p>
            </div>
            <div className="bg-white rounded-[22px] p-5 border border-black/5 shadow-sm">
              <p className="text-xs text-[#686868]">Confirmed Drop Plates</p>
              <p className="text-2xl font-extrabold text-[#16A36A] mt-1">{confirmedCampusOrders}</p>
            </div>
            <div className="bg-white rounded-[22px] p-5 border border-black/5 shadow-sm">
              <p className="text-xs text-[#686868]">Gross Kitchen Revenue</p>
              <p className="text-2xl font-extrabold text-[#242424] mt-1">₹{estimatedSales}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-[24px] p-6 border border-black/5 shadow-sm">
              <h2 className="font-display text-lg font-bold mb-4">
                Aggregated Campus Demand ({selectedCampus.collegeName})
              </h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={demandChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0e6df" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="interested" fill="#FC4C02" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white rounded-[24px] p-6 border border-black/5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold">Food Drop Performance</h2>
                <button
                  onClick={() => navigate('/restaurant/offers')}
                  className="text-xs font-bold text-[#FC4C02] hover:underline cursor-pointer"
                >
                  Manage All →
                </button>
              </div>
              {myDrops.length === 0 ? (
                <p className="text-sm text-[#686868]">No Food Drops launched yet for {partnerRestaurant.name}.</p>
              ) : (
                myDrops.map((d) => (
                  <div key={d.id} className="p-4 rounded-2xl bg-[#FFF8F4] space-y-2">
                    <div className="flex justify-between text-xs font-bold">
                      <span>{d.dishName}</span>
                      <span className={d.status === 'CANCELLED_REFUNDED' ? 'text-red-600' : 'text-[#16A36A]'}>
                        {d.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-[#686868] tabular-nums">
                      ₹{d.offerPrice} · {d.confirmedCount}/{d.minOrders} confirmed · Est. rev ₹
                      {d.confirmedCount * d.offerPrice}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Popular Dishes + Kitchen Profile Editor */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-[24px] p-6 border border-black/5 shadow-sm space-y-4">
              <h2 className="font-display text-lg font-bold">Popular Dishes ({partnerRestaurant.name})</h2>
              {popularDishes.length === 0 ? (
                <p className="text-xs text-[#686868]">Orders for this kitchen will rank top dishes here automatically.</p>
              ) : (
                <div className="divide-y divide-black/5">
                  {popularDishes.map((dish) => (
                    <div key={dish.name} className="py-3 flex items-center justify-between text-xs">
                      <span className="font-bold text-[#242424]">{dish.name}</span>
                      <span className="font-semibold text-[#FC4C02] tabular-nums">
                        {dish.qty} ordered · ₹{dish.revenue}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!canManagePartner) {
                  pushToast('Switch to Restaurant Partner role to edit profile.', 'error');
                  return;
                }
                updateRestaurantProfile(partnerRestaurant.id, {
                  tagline: profileTagline.trim() || partnerRestaurant.tagline,
                  studentOfferBadge: profileBadge.trim() || partnerRestaurant.studentOfferBadge,
                  pickupEstimate: profilePickup.trim() || partnerRestaurant.pickupEstimate,
                  operatingHours: profileHours.trim() || '10:00 AM – 11:00 PM',
                });
              }}
              className="bg-white rounded-[24px] p-6 border border-black/5 shadow-sm space-y-3"
            >
              <h2 className="font-display text-lg font-bold flex items-center gap-2">
                <Store size={18} className="text-[#FC4C02]" /> Kitchen Profile Settings
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#686868] mb-1">Student Offer Badge</label>
                  <input
                    type="text"
                    value={profileBadge}
                    onChange={(e) => setProfileBadge(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-black/15 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#686868] mb-1">Pickup Estimate</label>
                  <input
                    type="text"
                    value={profilePickup}
                    onChange={(e) => setProfilePickup(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-black/15 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#686868] mb-1">Operating Hours</label>
                  <input
                    type="text"
                    value={profileHours}
                    onChange={(e) => setProfileHours(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-black/15 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#686868] mb-1">Kitchen Tagline</label>
                <input
                  type="text"
                  value={profileTagline}
                  onChange={(e) => setProfileTagline(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-black/15 text-xs"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#242424] text-white text-xs font-bold cursor-pointer"
              >
                Save Kitchen Profile
              </button>
            </form>
          </div>
        </div>
      )}

      {section === 'demand' && (
        <div className="space-y-4">
          <div className="bg-[#FFF0E8] rounded-2xl p-4 text-xs font-semibold text-[#242424]">
            Aggregated Demand Feed for {selectedCampus.collegeName}: Individual student identities and private contact details are masked.
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {campusCravings.map((c) => (
              <div
                key={c.id}
                className="bg-white rounded-[22px] p-5 border border-black/5 shadow-sm flex flex-col justify-between space-y-4"
              >
                <div>
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-[#FC4C02]">{c.category}</span>
                    <span className="text-[#686868]">{c.status.replace('_', ' ')}</span>
                  </div>
                  <h3 className="font-bold text-lg text-[#242424] mt-1">{c.dishName}</h3>
                  <p className="text-xs text-[#686868] mt-1">
                    Target Budget: ₹{c.maxBudget} · Window: {c.preferredTime}
                  </p>
                  <p className="text-sm font-extrabold text-[#242424] mt-3 tabular-nums flex items-center gap-1.5">
                    <Users size={15} className="text-[#FC4C02]" /> {c.interestedCount} interested students
                  </p>
                </div>
                {c.linkedDropId ? (
                  <button
                    onClick={() => navigate(`/campus-crave/${c.linkedDropId}`)}
                    className="w-full py-2.5 rounded-xl bg-[#ECFDF5] text-[#16A36A] text-xs font-bold cursor-pointer"
                  >
                    View Live Drop →
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      setLinkedCravingId(c.id);
                      setDropDish(`${c.dishName} Campus Drop`);
                      setOfferPrice(Math.max(40, c.maxBudget - 10));
                      setOriginalPrice(c.maxBudget + 35);
                      navigate('/restaurant/create-drop');
                    }}
                    className="w-full py-2.5 rounded-xl bg-[#FC4C02] text-white text-xs font-bold cursor-pointer"
                  >
                    Create Food Drop from Demand →
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {section === 'create-drop' && (
        <form
          onSubmit={handleLaunchDrop}
          className="bg-white rounded-[26px] p-7 border border-black/8 shadow-sm max-w-2xl space-y-5"
        >
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#FC4C02]">
            <Flame size={15} /> Create Campus Crave Food Drop
          </div>
          <h2 className="font-display text-2xl font-extrabold text-[#242424]">
            Launch Group Offer for {selectedCampus.collegeName}
          </h2>

          <div>
            <label className="block text-xs font-bold text-[#686868] mb-1">Link to Campus Craving (Optional)</label>
            <select
              value={linkedCravingId}
              onChange={(e) => setLinkedCravingId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm bg-white"
            >
              <option value="">Standalone Campus Drop</option>
              {campusCravings.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.dishName} ({c.interestedCount} students)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#686868] mb-1">Offer Dish Title</label>
            <input
              type="text"
              required
              value={dropDish}
              onChange={(e) => setDropDish(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#686868] mb-1">Deal Description</label>
            <textarea
              rows={2}
              required
              value={dropDesc}
              onChange={(e) => setDropDesc(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm"
            />
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#686868] mb-1">Drop Price (₹)</label>
              <input
                type="number"
                min={20}
                value={offerPrice}
                onChange={(e) => setOfferPrice(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#686868] mb-1">Regular Price (₹)</label>
              <input
                type="number"
                min={25}
                value={originalPrice}
                onChange={(e) => setOriginalPrice(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#686868] mb-1">Min Confirmed Orders</label>
              <input
                type="number"
                min={2}
                max={200}
                value={minOrders}
                onChange={(e) => setMinOrders(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#686868] mb-1">Max Batch Quantity</label>
              <input
                type="number"
                min={minOrders}
                max={500}
                value={maxQuantity}
                onChange={(e) => setMaxQuantity(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#686868] mb-1">Offer Expiry Window (Hours)</label>
              <input
                type="number"
                min={1}
                max={48}
                value={expiresInHours}
                onChange={(e) => setExpiresInHours(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#686868] mb-1">Fulfilment Mode</label>
              <select
                value={fulfilmentType}
                onChange={(e) =>
                  setFulfilmentType(e.target.value as 'SHARED_PICKUP' | 'HOSTEL_DROP')
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm bg-white"
              >
                <option value="SHARED_PICKUP">Shared Campus Pickup</option>
                <option value="HOSTEL_DROP">Hostel Gate Batch Drop</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#686868] mb-1">Pickup / Drop Hub</label>
              <input
                type="text"
                required
                value={pickupPoint}
                onChange={(e) => setPickupPoint(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-3.5 rounded-xl bg-[#FC4C02] hover:bg-[#E9440A] text-white text-sm font-bold cursor-pointer"
          >
            Publish Food Drop to Campus
          </button>
        </form>
      )}

      {section === 'offers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Launch Restaurant Coupon Offer */}
          <form
            onSubmit={handleCreateOffer}
            className="lg:col-span-5 bg-white rounded-[24px] p-6 border border-black/8 shadow-sm space-y-4"
          >
            <h2 className="font-display text-lg font-bold flex items-center gap-2">
              <TicketPercent size={18} className="text-[#FC4C02]" /> Create Student Offer Coupon
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#686868] mb-1">Coupon Code</label>
                <input
                  type="text"
                  required
                  value={cpCode}
                  onChange={(e) => setCpCode(e.target.value.toUpperCase())}
                  placeholder="e.g. NIZAM25"
                  className="w-full px-3 py-2 rounded-xl border border-black/15 text-sm font-mono-num uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#686868] mb-1">Discount Type</label>
                <select
                  value={cpType}
                  onChange={(e) => setCpType(e.target.value as 'FLAT' | 'PERCENT')}
                  className="w-full px-3 py-2 rounded-xl border border-black/15 text-sm bg-white"
                >
                  <option value="FLAT">Flat ₹ Off</option>
                  <option value="PERCENT">Percent % Off</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#686868] mb-1">Offer Headline</label>
              <input
                type="text"
                required
                value={cpTitle}
                onChange={(e) => setCpTitle(e.target.value)}
                placeholder="e.g. ₹25 Off Hostel Dinner Orders"
                className="w-full px-3 py-2 rounded-xl border border-black/15 text-sm"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#686868] mb-1">
                  {cpType === 'FLAT' ? 'Value (₹)' : 'Percent (%)'}
                </label>
                <input
                  type="number"
                  min={5}
                  value={cpVal}
                  onChange={(e) => setCpVal(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-black/15 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#686868] mb-1">Min Order (₹)</label>
                <input
                  type="number"
                  min={30}
                  value={cpMin}
                  onChange={(e) => setCpMin(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-black/15 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#686868] mb-1">Max Uses</label>
                <input
                  type="number"
                  min={1}
                  value={cpLimit}
                  onChange={(e) => setCpLimit(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-black/15 text-sm tabular-nums"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#FC4C02] hover:bg-[#E9440A] text-white text-xs font-bold cursor-pointer"
            >
              Publish Offer to Student Pass Wallet
            </button>

            <div className="pt-3 border-t border-black/8 space-y-2">
              <p className="text-xs font-bold text-[#686868]">Active Coupons at {partnerRestaurant.name}</p>
              {myCoupons.map((c) => (
                <div key={c.id} className="p-3 rounded-xl bg-[#FFF8F4] flex items-center justify-between text-xs">
                  <div>
                    <span className="font-mono-num font-extrabold text-[#FC4C02]">{c.code}</span>
                    <p className="text-[#686868]">{c.title}</p>
                  </div>
                  <span className="font-semibold tabular-nums">{c.usedCount}/{c.redemptionLimit} used</span>
                </div>
              ))}
            </div>
          </form>

          {/* Right: Manage Active Food Drops */}
          <div className="lg:col-span-7 bg-white rounded-[24px] p-6 border border-black/8 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">Campus Crave Food Drops</h2>
              <button
                onClick={() => navigate('/restaurant/create-drop')}
                className="text-xs font-bold text-[#FC4C02] hover:underline cursor-pointer"
              >
                + New Food Drop
              </button>
            </div>
            {myDrops.length === 0 ? (
              <p className="text-sm text-[#686868]">No Food Drops yet. Create one from Campus Demand!</p>
            ) : (
              myDrops.map((d) => (
                <div key={d.id} className="p-4 rounded-2xl bg-[#FFF8F4] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-sm text-[#242424]">{d.dishName}</p>
                      <p className="text-xs text-[#686868] tabular-nums">
                        ₹{d.offerPrice} (Reg ₹{d.originalPrice}) · {d.confirmedCount}/{d.minOrders} confirmed · {d.pickupPoint}
                      </p>
                    </div>
                    <span className="text-xs font-bold text-[#16A36A]">{d.status.replace(/_/g, ' ')}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {d.status === 'ACTIVATED' && (
                      <>
                        {d.prepStage !== 'READY_FOR_PICKUP' && (
                          <button
                            onClick={() => advanceFoodDropPrepStage(d.id, 'READY_FOR_PICKUP')}
                            className="px-3.5 py-1.5 rounded-xl bg-[#242424] text-white text-xs font-bold cursor-pointer"
                          >
                            Ready for Pickup
                          </button>
                        )}
                        <button
                          onClick={() => completeFoodDrop(d.id)}
                          className="px-3.5 py-1.5 rounded-xl bg-[#16A36A] text-white text-xs font-bold cursor-pointer"
                        >
                          Mark Batch Completed
                        </button>
                      </>
                    )}
                    {d.status === 'OPEN' && (
                      <button
                        onClick={() => simulateExpireDrop(d.id)}
                        className="px-3.5 py-1.5 rounded-xl bg-black/5 text-[#242424] text-xs font-bold cursor-pointer"
                      >
                        Cancel &amp; Refund Holds
                      </button>
                    )}
                    <button
                      onClick={() => navigate(`/campus-crave/${d.id}`)}
                      className="px-3.5 py-1.5 rounded-xl bg-white border border-black/10 text-xs font-bold cursor-pointer"
                    >
                      Open Drop Page →
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {section === 'menu' && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddMenuItem}
            className="bg-white rounded-[22px] p-5 border border-black/5 shadow-sm grid grid-cols-1 sm:grid-cols-6 gap-3 items-end"
          >
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#686868] mb-1">New Dish Name</label>
              <input
                type="text"
                required
                value={newItemName}
                onChange={(e) => setNewItemName(e.target.value)}
                placeholder="e.g. Hyderabadi Paneer Bowl"
                className="w-full px-3 py-2 rounded-xl border border-black/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#686868] mb-1">Description</label>
              <input
                type="text"
                value={newItemDesc}
                onChange={(e) => setNewItemDesc(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-black/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#686868] mb-1">Category</label>
              <select
                value={newItemCat}
                onChange={(e) => setNewItemCat(e.target.value as MenuItem['category'])}
                className="w-full px-3 py-2 rounded-xl border border-black/15 text-sm bg-white"
              >
                {ALL_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#686868] mb-1">Price (₹)</label>
              <input
                type="number"
                min={20}
                value={newItemPrice}
                onChange={(e) => setNewItemPrice(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-black/15 text-sm tabular-nums"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newItemVeg}
                  onChange={(e) => setNewItemVeg(e.target.checked)}
                />
                Veg
              </label>
              <label
                title="Upload Dish Image (Express / MongoDB Storage)"
                className="p-2 rounded-xl bg-[#FFF8F4] border border-black/10 text-[#FC4C02] cursor-pointer hover:bg-[#FFF0E8]"
              >
                <ImagePlus size={15} />
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleDishImageUpload(e)}
                  className="hidden"
                />
              </label>
              <button
                type="submit"
                disabled={uploadingImage}
                className="flex-1 py-2 px-3 rounded-xl bg-[#FC4C02] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                + Add
              </button>
            </div>
          </form>

          <div className="bg-white rounded-[24px] p-6 border border-black/5 shadow-sm divide-y divide-black/5">
            {myMenu.map((item) => {
              const isEditing = editingItemId === item.id;
              return (
                <div key={item.id} className="py-3.5 flex flex-wrap items-center justify-between gap-4">
                  {isEditing ? (
                    <div className="flex flex-wrap items-center gap-2 flex-1">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="px-3 py-1.5 rounded-xl border border-black/15 text-sm font-semibold"
                      />
                      <input
                        type="number"
                        value={editPrice}
                        onChange={(e) => setEditPrice(Number(e.target.value))}
                        className="w-20 px-2.5 py-1.5 rounded-xl border border-black/15 text-sm font-bold tabular-nums"
                      />
                      <button
                        onClick={() => handleSaveEditItem(item.id)}
                        className="px-3 py-1.5 rounded-xl bg-[#16A36A] text-white text-xs font-bold cursor-pointer"
                      >
                        Save
                      </button>
                      <button
                        onClick={() => setEditingItemId(null)}
                        className="px-3 py-1.5 rounded-xl bg-black/5 text-xs font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div>
                      <p className="font-bold text-sm text-[#242424]">{item.name}</p>
                      <p className="text-xs text-[#686868]">
                        {item.category} · {item.isVeg ? 'Veg' : 'Non-Veg'}
                      </p>
                    </div>
                  )}

                  <div className="flex items-center gap-2.5">
                    <div className="flex items-center gap-1 text-xs">
                      <span>₹</span>
                      <input
                        type="number"
                        value={item.price}
                        onChange={(e) => updateMenuItemPrice(item.id, Number(e.target.value) || item.price)}
                        className="w-16 px-2 py-1 rounded-lg border border-black/15 font-bold tabular-nums"
                      />
                    </div>
                    <button
                      onClick={() => {
                        setEditingItemId(item.id);
                        setEditName(item.name);
                        setEditPrice(item.price);
                      }}
                      className="p-1.5 rounded-lg bg-black/5 text-[#242424] cursor-pointer"
                      aria-label="Edit dish"
                    >
                      <Edit3 size={13} />
                    </button>
                    <button
                      onClick={() => toggleMenuItemAvailability(item.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                        item.isAvailable ? 'bg-[#ECFDF5] text-[#16A36A]' : 'bg-black/5 text-[#686868]'
                      }`}
                    >
                      {item.isAvailable ? 'Available' : 'Paused'}
                    </button>
                    <button
                      onClick={() => deleteMenuItem(item.id)}
                      className="p-1.5 rounded-lg bg-red-50 text-red-600 cursor-pointer"
                      aria-label="Delete dish"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {section === 'orders' && (
        <div className="bg-white rounded-[24px] p-6 border border-black/5 shadow-sm divide-y divide-black/5">
          {myOrders.length === 0 ? (
            <p className="text-sm text-[#686868]">No direct orders yet for {partnerRestaurant.name}.</p>
          ) : (
            myOrders.map((o) => (
              <div key={o.id} className="py-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="font-bold text-sm text-[#242424]">
                    #{o.id} · {o.userName} ({o.fulfilmentType})
                  </p>
                  <p className="text-xs text-[#686868] mt-0.5">
                    {o.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')} · ₹{o.totalAmount}
                  </p>
                </div>
                <select
                  value={o.status}
                  onChange={(e) => updateOrderStatus(o.id, e.target.value as OrderStatus)}
                  className="px-3 py-2 rounded-xl border border-black/15 text-xs font-bold bg-white cursor-pointer"
                >
                  <option value="PLACED">PLACED</option>
                  <option value="PREPARING">PREPARING</option>
                  <option value="READY_FOR_PICKUP">READY FOR PICKUP</option>
                  <option value="DELIVERED">DELIVERED</option>
                  <option value="CANCELLED">CANCELLED</option>
                </select>
              </div>
            ))
          )}
        </div>
      )}

      {section === 'reviews' && (
        <div className="bg-white rounded-[24px] p-6 border border-black/5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold">
                Customer Ratings &amp; Reviews ({partnerRestaurant.name})
              </h2>
              <p className="text-xs text-[#686868]">
                Respond directly to verified student order feedback.
              </p>
            </div>
            <span className="px-3.5 py-1.5 rounded-xl bg-[#ECFDF5] text-[#16A36A] text-xs font-extrabold tabular-nums">
              ★ {partnerRestaurant.rating} Avg ({partnerRestaurant.reviewCount}+ ratings)
            </span>
          </div>
          {(() => {
            const kitchenReviews = (ecosystem.reviews || []).filter(
              (r) => r.restaurantId === partnerRestaurant.id && r.moderationStatus === 'VISIBLE'
            );
            if (kitchenReviews.length === 0) {
              return (
                <p className="text-sm text-[#686868]">
                  No student dish reviews submitted for {partnerRestaurant.name} yet.
                </p>
              );
            }
            return (
              <div className="divide-y divide-black/5">
                {kitchenReviews.map((rev) => (
                  <div key={rev.id} className="py-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div>
                        <p className="font-bold text-sm text-[#242424]">
                          {rev.dishName} · {rev.userName}
                        </p>
                        <p className="text-[#686868]">Order #{rev.orderId}</p>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-[#ECFDF5] text-[#16A36A] font-extrabold tabular-nums">
                        ★ {rev.rating}.0
                      </span>
                    </div>
                    <p className="text-xs text-[#242424]">{rev.comment}</p>
                    {rev.partnerReply ? (
                      <div className="p-3 rounded-xl bg-[#FFF8F4] text-xs border-l-2 border-[#FC4C02]">
                        <span className="font-bold text-[#FC4C02]">Your Reply:</span> {rev.partnerReply}
                      </div>
                    ) : (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          const txt = (replyDrafts[rev.id] || '').trim();
                          if (!txt) return;
                          const ok = await replyFoodReview(rev.id, txt);
                          if (ok) setReplyDrafts((prev) => ({ ...prev, [rev.id]: '' }));
                        }}
                        className="flex gap-2"
                      >
                        <input
                          type="text"
                          value={replyDrafts[rev.id] || ''}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({ ...prev, [rev.id]: e.target.value }))
                          }
                          placeholder="Thank the student or share kitchen update..."
                          className="flex-1 px-3 py-2 rounded-xl border border-black/15 text-xs"
                        />
                        <button
                          type="submit"
                          className="px-4 py-2 rounded-xl bg-[#FC4C02] text-white text-xs font-bold cursor-pointer"
                        >
                          Reply
                        </button>
                      </form>
                    )}
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
};

export const CampusAdminPage: React.FC = () => {
  const {
    ecosystem,
    selectedCampusId,
    selectedCampus,
    createCommunityPost,
    deleteCommunityPost,
    verifyStudentAccount,
    resolveSupportTicket,
    addCampusLocation,
    moderateFoodReview,
    currentUser,
    switchDemoUser,
    isDemoModeEnabled,
    pushToast,
  } = useApp();

  const canManageCampus =
    currentUser.role === 'CAMPUS_ADMIN' || currentUser.role === 'PLATFORM_ADMIN';

  const [announcementTitle, setAnnouncementTitle] = useState('');
  const [announcementBody, setAnnouncementBody] = useState('');
  const [postKind, setPostKind] = useState<'ANNOUNCEMENT' | 'CAMPUS_EVENT'>('ANNOUNCEMENT');
  const [eventTime, setEventTime] = useState('Friday, 7:00 PM');
  const [newLocationKind, setNewLocationKind] = useState<'hostels' | 'pickupHubs'>('pickupHubs');
  const [newLocationValue, setNewLocationValue] = useState('');

  const campusRestaurants = ecosystem.restaurants.filter(
    (r) => r.campusId === selectedCampusId || r.servedCampusIds.includes(selectedCampusId)
  );

  const campusPosts = ecosystem.communityPosts.filter((p) => p.campusId === selectedCampusId);
  const campusCravings = ecosystem.cravings.filter((c) => c.campusId === selectedCampusId);
  const campusStudents = ecosystem.users.filter(
    (u) => u.role === 'STUDENT' && u.campusId === selectedCampusId
  );
  const pendingCount = campusStudents.filter((s) => s.verificationStatus === 'PENDING').length;
  const campusTickets = (ecosystem.supportTickets || []).filter((t) => t.campusId === selectedCampusId);

  const campusAnalyticsData = useMemo(() => {
    const map: Record<string, number> = {};
    campusCravings.forEach((c) => {
      map[c.category] = (map[c.category] || 0) + c.interestedCount;
    });
    return Object.entries(map).map(([category, demand]) => ({ category, demand }));
  }, [campusCravings]);

  const handlePublishAnnouncement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageCampus) {
      pushToast('Switch to Campus Admin role to publish campus announcements/events.', 'error');
      return;
    }
    if (!announcementTitle.trim() || !announcementBody.trim()) return;
    createCommunityPost({
      postType: postKind,
      title: announcementTitle.trim(),
      body: announcementBody.trim(),
      hostelTag: 'Campus-Wide',
      eventTime: postKind === 'CAMPUS_EVENT' ? eventTime : undefined,
      eventLocation: postKind === 'CAMPUS_EVENT' ? selectedCampus.pickupHubs[0] : undefined,
    });
    setAnnouncementTitle('');
    setAnnouncementBody('');
  };

  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="bg-white rounded-[26px] p-6 border border-black/8 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#FC4C02]">Campus Admin Console</p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#242424] mt-1">
            {selectedCampus.collegeName} — {selectedCampus.campusName}
          </h1>
          <p className="text-xs text-[#686868] mt-1">
            Pickup Hubs: {selectedCampus.pickupHubs.join(' · ')}
          </p>
        </div>
        {isDemoModeEnabled && !canManageCampus && (
          <button
            onClick={() => switchDemoUser('campus-admin-1')}
            className="px-4 py-2 rounded-xl bg-[#FFF0E8] text-[#FC4C02] text-xs font-bold cursor-pointer"
          >
            Switch to Campus Admin Role
          </button>
        )}
      </div>

      {!canManageCampus && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-semibold text-amber-900 flex items-center gap-2">
            <Lock size={14} className="shrink-0" />
            Viewing Campus Admin Console as <strong>{currentUser.role.replace('_', ' ')}</strong>. Sign in as Campus Admin to verify students or moderate posts.
          </p>
          {isDemoModeEnabled && (
            <button
              onClick={() => switchDemoUser('campus-admin-1')}
              className="px-3.5 py-1.5 rounded-xl bg-[#FC4C02] text-white text-xs font-bold cursor-pointer"
            >
              Unlock Campus Admin
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
        <div className="bg-white rounded-2xl p-5 border border-black/5">
          <p className="text-xs text-[#686868]">Active Campus Students</p>
          <p className="text-2xl font-extrabold mt-1">{selectedCampus.activeStudents}</p>
        </div>
        <div className="bg-white rounded-2xl p-5 border border-black/5">
          <p className="text-xs text-[#686868]">Pending Student Verifications</p>
          <p className="text-2xl font-extrabold text-[#FC4C02] mt-1">{pendingCount}</p>
        </div>
        <div className="bg-white rounded-2xl p-5 border border-black/5">
          <p className="text-xs text-[#686868]">Open Campus Cravings</p>
          <p className="text-2xl font-extrabold mt-1">{campusCravings.length}</p>
        </div>
        <div className="bg-white rounded-2xl p-5 border border-black/5">
          <p className="text-xs text-[#686868]">Community Posts</p>
          <p className="text-2xl font-extrabold text-[#16A36A] mt-1">{campusPosts.length}</p>
        </div>
      </div>

      {/* Student Verification Queue + Campus Demand Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white rounded-[24px] p-6 border border-black/8 shadow-sm space-y-4">
          <h2 className="font-display text-lg font-bold flex items-center gap-2">
            <ShieldCheck size={18} className="text-[#FC4C02]" /> Student Verification Queue ({campusStudents.length})
          </h2>
          <div className="divide-y divide-black/5">
            {campusStudents.map((stu) => {
              const verified = stu.verificationStatus === 'SIMULATED_VERIFIED';
              return (
                <div key={stu.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-sm text-[#242424]">{stu.name}</p>
                    <p className="text-xs text-[#686868]">
                      {stu.email} {stu.collegeIdNumber ? `· ID: ${stu.collegeIdNumber}` : ''}
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      if (!canManageCampus) {
                        pushToast('Switch to Campus Admin role to verify students.', 'error');
                        return;
                      }
                      verifyStudentAccount(stu.id, verified ? 'PENDING' : 'SIMULATED_VERIFIED');
                    }}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                      verified
                        ? 'bg-[#ECFDF5] text-[#16A36A]'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                  >
                    {verified ? 'Verified · Toggle' : 'Verify Student ID'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-[24px] p-6 border border-black/8 shadow-sm space-y-4">
          <h2 className="font-display text-lg font-bold">Campus Crave Demand by Category</h2>
          {campusAnalyticsData.length === 0 ? (
            <p className="text-xs text-[#686868]">No campus cravings recorded yet.</p>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={campusAnalyticsData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0e6df" />
                  <XAxis dataKey="category" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="demand" fill="#FC4C02" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Publish Campus Event or Official Announcement */}
      <form
        onSubmit={handlePublishAnnouncement}
        className="bg-white rounded-[24px] p-6 border border-black/8 shadow-sm space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold">Publish Campus Food Event or Announcement</h2>
          <div className="inline-flex bg-[#FFF8F4] p-1 rounded-xl border border-black/8 text-xs font-bold">
            <button
              type="button"
              onClick={() => setPostKind('ANNOUNCEMENT')}
              className={`px-3 py-1 rounded-lg cursor-pointer ${
                postKind === 'ANNOUNCEMENT' ? 'bg-[#FC4C02] text-white' : 'text-[#686868]'
              }`}
            >
              Announcement
            </button>
            <button
              type="button"
              onClick={() => setPostKind('CAMPUS_EVENT')}
              className={`px-3 py-1 rounded-lg cursor-pointer ${
                postKind === 'CAMPUS_EVENT' ? 'bg-[#FC4C02] text-white' : 'text-[#686868]'
              }`}
            >
              Campus Event
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            required
            value={announcementTitle}
            onChange={(e) => setAnnouncementTitle(e.target.value)}
            placeholder="Headline (e.g. Exam Week Night Canteen Extended)"
            className={`${postKind === 'CAMPUS_EVENT' ? 'sm:col-span-2' : 'sm:col-span-3'} px-4 py-2.5 rounded-xl border border-black/15 text-sm`}
          />
          {postKind === 'CAMPUS_EVENT' && (
            <input
              type="text"
              value={eventTime}
              onChange={(e) => setEventTime(e.target.value)}
              placeholder="Event Time"
              className="px-4 py-2.5 rounded-xl border border-black/15 text-sm"
            />
          )}
        </div>
        <textarea
          rows={2}
          required
          value={announcementBody}
          onChange={(e) => setAnnouncementBody(e.target.value)}
          placeholder="Details for students..."
          className="w-full px-4 py-2.5 rounded-xl border border-black/15 text-sm"
        />
        <button
          type="submit"
          className="px-5 py-2.5 rounded-xl bg-[#FC4C02] text-white text-xs font-bold cursor-pointer"
        >
          {postKind === 'CAMPUS_EVENT' ? 'Publish Campus Event' : 'Publish Announcement'}
        </button>
      </form>

      {/* Restaurant Participation + Campus Hostels/Pickup Hub Management */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-[24px] p-6 border border-black/5 shadow-sm space-y-3">
          <h2 className="font-display text-lg font-bold flex items-center gap-2">
            <Store size={18} className="text-[#FC4C02]" /> Campus Restaurant Participation ({campusRestaurants.length})
          </h2>
          <div className="divide-y divide-black/5">
            {campusRestaurants.map((r) => {
              const dropsCount = ecosystem.foodDrops.filter((d) => d.restaurantId === r.id).length;
              return (
                <div key={r.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-bold text-sm text-[#242424]">{r.name}</p>
                    <p className="text-[#686868]">{r.cuisines.join(' · ')} · ★ {r.rating}</p>
                  </div>
                  <span className={`px-2.5 py-1 rounded-lg font-bold ${r.approved ? 'bg-[#ECFDF5] text-[#16A36A]' : 'bg-amber-50 text-amber-700'}`}>
                    {r.approved ? `${dropsCount} drops` : 'Pending Approval'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!canManageCampus) {
              pushToast('Switch to Campus Admin role to add campus locations.', 'error');
              return;
            }
            if (!newLocationValue.trim()) return;
            addCampusLocation(selectedCampusId, newLocationKind, newLocationValue);
            setNewLocationValue('');
          }}
          className="bg-white rounded-[24px] p-6 border border-black/5 shadow-sm space-y-4"
        >
          <h2 className="font-display text-lg font-bold">Manage Hostels &amp; Pickup Hubs</h2>
          <div className="text-xs text-[#686868] space-y-1">
            <p><strong>Hostels:</strong> {selectedCampus.hostels.join(', ')}</p>
            <p><strong>Pickup Hubs:</strong> {selectedCampus.pickupHubs.join(', ')}</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select
              value={newLocationKind}
              onChange={(e) => setNewLocationKind(e.target.value as 'hostels' | 'pickupHubs')}
              className="px-3 py-2 rounded-xl border border-black/15 text-xs font-semibold bg-white"
            >
              <option value="pickupHubs">Pickup Hub</option>
              <option value="hostels">Hostel Block</option>
            </select>
            <input
              type="text"
              value={newLocationValue}
              onChange={(e) => setNewLocationValue(e.target.value)}
              placeholder="e.g. Himalaya Mess Hub"
              className="sm:col-span-2 px-3 py-2 rounded-xl border border-black/15 text-xs"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-[#FC4C02] text-white text-xs font-bold cursor-pointer"
          >
            + Add Location to {selectedCampus.collegeName}
          </button>
        </form>
      </div>

      {/* Moderation & Campus Support Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-[24px] p-6 border border-black/5 shadow-sm space-y-3">
          <h2 className="font-display text-lg font-bold">Moderate Campus Community Posts &amp; Reviews</h2>
          <div className="divide-y divide-black/5">
            {campusPosts.map((p) => (
              <div key={p.id} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="font-bold text-sm">
                    {p.title} {p.reported ? '· Flagged' : ''}
                  </p>
                  <p className="text-xs text-[#686868]">
                    {p.authorName} · {p.postType.replace(/_/g, ' ')}
                  </p>
                </div>
                <button
                  onClick={() => {
                    if (!canManageCampus) {
                      pushToast('Switch to Campus Admin role to moderate posts.', 'error');
                      return;
                    }
                    deleteCommunityPost(p.id);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-red-50 text-red-600 text-xs font-bold cursor-pointer"
                >
                  <Trash2 size={13} /> Remove
                </button>
              </div>
            ))}
          </div>
          {(ecosystem.reviews || []).filter((r) => r.campusId === selectedCampusId).length > 0 && (
            <div className="pt-3 border-t border-black/8 space-y-2">
              <p className="text-xs font-bold uppercase text-[#686868]">Customer Food Reviews Moderation</p>
              {(ecosystem.reviews || [])
                .filter((r) => r.campusId === selectedCampusId)
                .slice(0, 6)
                .map((rev) => (
                  <div key={rev.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-bold text-[#242424]">
                        {rev.dishName} (★ {rev.rating}) {rev.reported ? '· Flagged' : ''}
                      </p>
                      <p className="text-[#686868] truncate max-w-[260px]">{rev.comment}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        canManageCampus &&
                        void moderateFoodReview(
                          rev.id,
                          rev.moderationStatus === 'VISIBLE' ? 'HIDDEN' : 'VISIBLE'
                        )
                      }
                      className={`px-3 py-1 rounded-lg font-bold cursor-pointer ${
                        rev.moderationStatus === 'VISIBLE'
                          ? 'bg-black/5 text-[#242424]'
                          : 'bg-red-50 text-red-600'
                      }`}
                    >
                      {rev.moderationStatus === 'VISIBLE' ? 'Hide' : 'Hidden · Restore'}
                    </button>
                  </div>
                ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-[24px] p-6 border border-black/5 shadow-sm space-y-3">
          <h2 className="font-display text-lg font-bold">Campus Support Tickets ({campusTickets.length})</h2>
          {campusTickets.length === 0 ? (
            <p className="text-xs text-[#686868]">No support tickets for {selectedCampus.collegeName}.</p>
          ) : (
            <div className="divide-y divide-black/5">
              {campusTickets.map((t) => (
                <div key={t.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-sm">{t.subject}</p>
                    <p className="text-xs text-[#686868]">{t.userName} · {t.category.replace(/_/g, ' ')}</p>
                  </div>
                  <button
                    onClick={() => resolveSupportTicket(t.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                      t.status === 'RESOLVED' ? 'bg-[#ECFDF5] text-[#16A36A]' : 'bg-[#FFF0E8] text-[#FC4C02]'
                    }`}
                  >
                    {t.status === 'RESOLVED' ? 'Resolved' : 'Mark Resolved'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const PlatformAdminPage: React.FC = () => {
  const {
    ecosystem,
    toggleRestaurantApproval,
    updateUserRole,
    createCampaign,
    toggleCampaignStatus,
    addCampus,
    resolveSupportTicket,
    currentUser,
    switchDemoUser,
    isDemoModeEnabled,
    pushToast,
  } = useApp();

  const isPlatformAdmin = currentUser.role === 'PLATFORM_ADMIN';

  const [collegeName, setCollegeName] = useState('');
  const [campusName, setCampusName] = useState('');
  const [city, setCity] = useState('');
  const [campTitle, setCampTitle] = useState('');
  const [campDesc, setCampDesc] = useState('');
  const [campCampusId, setCampCampusId] = useState('ALL');
  const [campCode, setCampCode] = useState('');

  const platformGmv = useMemo(
    () =>
      ecosystem.orders
        .filter((o) => o.status !== 'CANCELLED')
        .reduce((s, o) => s + o.totalAmount, 0),
    [ecosystem.orders]
  );

  const collegeAnalytics = useMemo(
    () =>
      ecosystem.campuses.map((c) => ({
        name: c.collegeName,
        orders: ecosystem.orders.filter((o) => o.campusId === c.id && o.status !== 'CANCELLED').length,
        cravings: ecosystem.cravings.filter((cr) => cr.campusId === c.id).length,
      })),
    [ecosystem.campuses, ecosystem.orders, ecosystem.cravings]
  );

  const handleAddCampus = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPlatformAdmin) {
      pushToast('Switch to Platform Admin role to onboard new campuses.', 'error');
      return;
    }
    if (!collegeName.trim() || !campusName.trim() || !city.trim()) return;
    addCampus({
      collegeName: collegeName.trim(),
      campusName: campusName.trim(),
      city: city.trim(),
      hostels: ['Hostel Block A', 'Hostel Block B'],
      pickupHubs: ['Main Gate Pickup Hub'],
    });
    setCollegeName('');
    setCampusName('');
    setCity('');
  };

  const handleLaunchCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPlatformAdmin) {
      pushToast('Switch to Platform Admin role to manage campaigns.', 'error');
      return;
    }
    if (!campTitle.trim() || !campDesc.trim()) return;
    createCampaign({
      title: campTitle,
      description: campDesc,
      campusId: campCampusId,
      couponCode: campCode,
    });
    setCampTitle('');
    setCampDesc('');
    setCampCode('');
  };

  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="bg-white rounded-[26px] p-6 border border-black/8 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#FC4C02]">Platform Admin Console</p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#242424] mt-1">
            Swiggy Student Network Operations
          </h1>
          <p className="text-xs text-[#686868] mt-1">
            Manage users, colleges, restaurant approvals, platform campaigns, and network analytics.
          </p>
        </div>
        {isDemoModeEnabled && !isPlatformAdmin && (
          <button
            onClick={() => switchDemoUser('platform-admin-1')}
            className="px-4 py-2 rounded-xl bg-[#FFF0E8] text-[#FC4C02] text-xs font-bold cursor-pointer"
          >
            Switch to Platform Admin
          </button>
        )}
      </div>

      {!isPlatformAdmin && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-semibold text-amber-900 flex items-center gap-2">
            <Lock size={14} className="shrink-0" />
            Viewing Platform Admin Console as <strong>{currentUser.role.replace('_', ' ')}</strong>. Switch role to approve restaurants, manage users, or launch campaigns.
          </p>
          {isDemoModeEnabled && (
            <button
              onClick={() => switchDemoUser('platform-admin-1')}
              className="px-3.5 py-1.5 rounded-xl bg-[#FC4C02] text-white text-xs font-bold cursor-pointer"
            >
              Unlock Platform Admin
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
        <div className="bg-white rounded-2xl p-5 border border-black/5">
          <p className="text-xs text-[#686868]">Colleges · Users</p>
          <p className="text-2xl font-extrabold mt-1">
            {ecosystem.campuses.length} · {ecosystem.users.length}
          </p>
        </div>
        <div className="bg-white rounded-2xl p-5 border border-black/5">
          <p className="text-xs text-[#686868]">Restaurant Partners</p>
          <p className="text-2xl font-extrabold mt-1">{ecosystem.restaurants.length}</p>
        </div>
        <div className="bg-white rounded-2xl p-5 border border-black/5">
          <p className="text-xs text-[#686868]">Platform GMV (Demo)</p>
          <p className="text-2xl font-extrabold text-[#FC4C02] mt-1">₹{platformGmv}</p>
        </div>
        <div className="bg-white rounded-2xl p-5 border border-black/5">
          <p className="text-xs text-[#686868]">Active Campaigns</p>
          <p className="text-2xl font-extrabold text-[#16A36A] mt-1">
            {(ecosystem.campaigns || []).filter((c) => c.status === 'ACTIVE').length}
          </p>
        </div>
      </div>

      {/* Platform Analytics Chart + Campaigns */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 bg-white rounded-[24px] p-6 border border-black/5 shadow-sm space-y-4">
          <h2 className="font-display text-lg font-bold">Orders &amp; Cravings by College</h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={collegeAnalytics}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0e6df" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="orders" name="Orders" fill="#FC4C02" radius={[6, 6, 0, 0]} />
                <Bar dataKey="cravings" name="Cravings" fill="#16A36A" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white rounded-[24px] p-6 border border-black/5 shadow-sm space-y-4">
          <h2 className="font-display text-lg font-bold">Platform Campaigns</h2>
          <form onSubmit={handleLaunchCampaign} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={campTitle}
                onChange={(e) => setCampTitle(e.target.value)}
                placeholder="Campaign Title"
                className="px-3 py-2 rounded-xl border border-black/15 text-xs"
              />
              <select
                value={campCampusId}
                onChange={(e) => setCampCampusId(e.target.value)}
                className="px-3 py-2 rounded-xl border border-black/15 text-xs bg-white"
              >
                <option value="ALL">All Campuses</option>
                {ecosystem.campuses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.collegeName}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                value={campDesc}
                onChange={(e) => setCampDesc(e.target.value)}
                placeholder="Campaign Description"
                className="sm:col-span-2 px-3 py-2 rounded-xl border border-black/15 text-xs"
              />
              <input
                type="text"
                value={campCode}
                onChange={(e) => setCampCode(e.target.value.toUpperCase())}
                placeholder="Code (opt)"
                className="px-3 py-2 rounded-xl border border-black/15 text-xs font-mono-num uppercase"
              />
            </div>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#FC4C02] text-white text-xs font-bold cursor-pointer">
              + Launch Campaign
            </button>
          </form>

          <div className="divide-y divide-black/5 pt-2">
            {(ecosystem.campaigns || []).map((cp) => (
              <div key={cp.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-bold text-[#242424]">{cp.title}</p>
                  <p className="text-[#686868]">{cp.campusId} {cp.couponCode ? `· ${cp.couponCode}` : ''}</p>
                </div>
                <button
                  onClick={() => isPlatformAdmin && toggleCampaignStatus(cp.id)}
                  className={`px-3 py-1 rounded-xl font-bold cursor-pointer ${
                    cp.status === 'ACTIVE' ? 'bg-[#ECFDF5] text-[#16A36A]' : 'bg-black/5 text-[#686868]'
                  }`}
                >
                  {cp.status}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* User Role Management */}
      <div className="bg-white rounded-[24px] p-6 border border-black/5 shadow-sm space-y-4">
        <h2 className="font-display text-lg font-bold flex items-center gap-2">
          <Users size={18} className="text-[#FC4C02]" /> User Accounts &amp; Role Management ({ecosystem.users.length})
        </h2>
        <div className="divide-y divide-black/5">
          {ecosystem.users.map((u) => (
            <div key={u.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-bold text-sm">{u.name}</p>
                <p className="text-xs text-[#686868]">{u.email} · Campus: {u.campusId}</p>
              </div>
              <select
                value={u.role}
                disabled={!isPlatformAdmin}
                onChange={(e) => updateUserRole(u.id, e.target.value as UserRole)}
                className="px-3 py-1.5 rounded-xl border border-black/15 text-xs font-bold bg-white cursor-pointer disabled:opacity-60"
              >
                <option value="STUDENT">STUDENT</option>
                <option value="RESTAURANT_PARTNER">RESTAURANT PARTNER</option>
                <option value="CAMPUS_ADMIN">CAMPUS ADMIN</option>
                <option value="PLATFORM_ADMIN">PLATFORM ADMIN</option>
              </select>
            </div>
          ))}
        </div>
      </div>

      {/* Approve Restaurants */}
      <div className="bg-white rounded-[24px] p-6 border border-black/5 shadow-sm space-y-4">
        <h2 className="font-display text-lg font-bold flex items-center gap-2">
          <Store size={18} className="text-[#FC4C02]" /> Restaurant Partner Approvals
        </h2>
        <div className="divide-y divide-black/5">
          {ecosystem.restaurants.map((r) => (
            <div key={r.id} className="py-3.5 flex items-center justify-between gap-4">
              <div>
                <p className="font-bold text-sm">{r.name}</p>
                <p className="text-xs text-[#686868]">{r.cuisines.join(' · ')} · ★ {r.rating}</p>
              </div>
              <button
                onClick={() => {
                  if (!isPlatformAdmin) {
                    pushToast('Switch to Platform Admin role to approve restaurants.', 'error');
                    return;
                  }
                  toggleRestaurantApproval(r.id);
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                  r.approved ? 'bg-[#ECFDF5] text-[#16A36A]' : 'bg-amber-50 text-amber-700'
                }`}
              >
                <CheckCircle2 size={14} /> {r.approved ? 'Approved' : 'Pending Approval'}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* System Activity & Platform Reports */}
      <div className="bg-white rounded-[24px] p-6 border border-black/5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold">System Activity &amp; Support Reports</h2>
          <span className="text-xs font-bold text-[#686868] tabular-nums">
            {ecosystem.orders.filter((o) => !o.isSimulatedDemo).length} Live ·{' '}
            {ecosystem.orders.filter((o) => o.isSimulatedDemo).length} Demo Orders ·{' '}
            {(ecosystem.supportTickets || []).filter((t) => t.status === 'OPEN').length} Open Tickets
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <p className="text-xs font-bold text-[#686868] uppercase">Recent Notifications &amp; Triggers</p>
            {(ecosystem.notifications || []).slice(0, 4).map((n) => (
              <div key={n.id} className="p-3 rounded-xl bg-[#FFF8F4] text-xs">
                <p className="font-bold text-[#242424]">{n.title}</p>
                <p className="text-[#686868] mt-0.5">{n.message}</p>
              </div>
            ))}
          </div>
          <div className="space-y-2">
            <p className="text-xs font-bold text-[#686868] uppercase">Platform Support Escalations</p>
            {(ecosystem.supportTickets || []).slice(0, 4).map((t) => (
              <div key={t.id} className="p-3 rounded-xl bg-[#FFF8F4] flex items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-bold text-[#242424]">{t.subject}</p>
                  <p className="text-[#686868]">{t.userName} · {t.category.replace(/_/g, ' ')}</p>
                </div>
                <button
                  onClick={() => isPlatformAdmin && resolveSupportTicket(t.id)}
                  className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                    t.status === 'RESOLVED' ? 'bg-[#ECFDF5] text-[#16A36A]' : 'bg-[#FFF0E8] text-[#FC4C02]'
                  }`}
                >
                  {t.status}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Add College / Campus */}
      <form
        onSubmit={handleAddCampus}
        className="bg-white rounded-[24px] p-6 border border-black/5 shadow-sm space-y-4"
      >
        <h2 className="font-display text-lg font-bold flex items-center gap-2">
          <ShieldCheck size={18} className="text-[#FC4C02]" /> Onboard New College Campus
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <input
            type="text"
            required
            value={collegeName}
            onChange={(e) => setCollegeName(e.target.value)}
            placeholder="College (e.g. BITS Pilani)"
            className="px-3.5 py-2.5 rounded-xl border border-black/15 text-sm"
          />
          <input
            type="text"
            required
            value={campusName}
            onChange={(e) => setCampusName(e.target.value)}
            placeholder="Campus Zone"
            className="px-3.5 py-2.5 rounded-xl border border-black/15 text-sm"
          />
          <input
            type="text"
            required
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="City"
            className="px-3.5 py-2.5 rounded-xl border border-black/15 text-sm"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#FC4C02] text-white text-xs font-bold cursor-pointer"
        >
          <Plus size={14} /> Add Campus Hub
        </button>
      </form>

      {/* Admin Security Audit Logs */}
      <div className="bg-white rounded-[24px] p-6 border border-black/5 shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold flex items-center gap-2">
            <ShieldCheck size={18} className="text-[#FC4C02]" /> Security Audit Log
          </h2>
          <span className="text-xs font-bold text-[#686868] tabular-nums">
            {(ecosystem.auditLogs || []).length} events recorded
          </span>
        </div>
        {(ecosystem.auditLogs || []).length === 0 ? (
          <p className="text-xs text-[#686868]">
            Sensitive admin actions (verifications, approvals, role assignments, campus &amp; campaign changes) appear here automatically.
          </p>
        ) : (
          <div className="divide-y divide-black/5 max-h-64 overflow-y-auto">
            {(ecosystem.auditLogs || []).slice(0, 15).map((log) => (
              <div key={log.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-bold text-[#242424]">{log.action.replace(/_/g, ' ')}</p>
                  <p className="text-[#686868]">{log.summary}</p>
                </div>
                <span className="text-[11px] font-semibold text-[#686868] shrink-0">
                  {log.actorRole}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
