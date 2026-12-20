import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Clock,
  CreditCard,
  Flag,
  MessageSquare,
  Minus,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  ShoppingBag,
  Smartphone,
  Star,
  TicketPercent,
  Trash2,
  Wallet,
  XCircle,
} from 'lucide-react';
import { DishVisual } from '../components/DishVisual.tsx';
import { useApp } from '../context/AppContext.tsx';
import { apiClient, uploadDishImage } from '../lib/api.ts';
import { previewSlotSplitPricing } from '../lib/deliveryFee.ts';
import type { FoodReview, MenuAddon, Order } from '../types/swiggy.ts';

export const DiscoverPage: React.FC<{ restaurantsOnly?: boolean }> = ({ restaurantsOnly = false }) => {
  const {
    ecosystem,
    selectedCampus,
    selectedCampusId,
    searchQuery,
    setSearchQuery,
    addToCart,
    cart,
    cartCount,
    cartSubtotal,
    updateCartQty,
    recentlyViewedIds,
    navigate,
  } = useApp();

  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [quickFilter, setQuickFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'POPULAR' | 'PRICE_ASC' | 'RATING'>('POPULAR');

  const categories = [
    'ALL',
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

  const quickFilters = [
    { id: 'ALL', label: 'All Deals' },
    { id: 'UNDER_99', label: 'Under ₹99' },
    { id: 'UNDER_149', label: 'Under ₹149' },
    { id: 'UNDER_199', label: 'Under ₹199' },
    { id: 'BEST_RATED', label: 'Best rated' },
    { id: 'VEG', label: 'Vegetarian' },
    { id: 'COMBO', label: 'Budget combos' },
    { id: 'LATE_NIGHT', label: 'Late-night food' },
  ];

  const filteredRestaurants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ecosystem.restaurants
      .filter((r) => r.approved && (r.servedCampusIds.includes(selectedCampusId) || r.campusId === selectedCampusId))
      .filter((r) => {
        if (quickFilter === 'VEG' && !r.isPureVeg) return false;
        if (!q) return true;
        return (
          r.name.toLowerCase().includes(q) ||
          r.cuisines.some((c) => c.toLowerCase().includes(q))
        );
      });
  }, [ecosystem.restaurants, quickFilter, searchQuery, selectedCampusId]);

  const activeRestaurantIds = useMemo(
    () =>
      new Set(
        ecosystem.restaurants
          .filter((r) => r.approved && (r.servedCampusIds.includes(selectedCampusId) || r.campusId === selectedCampusId))
          .map((r) => r.id)
      ),
    [ecosystem.restaurants, selectedCampusId]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = ecosystem.menuItems.filter((item) => {
      if (!activeRestaurantIds.has(item.restaurantId)) return false;
      if (selectedCategory !== 'ALL' && item.category !== selectedCategory) return false;
      if (quickFilter === 'UNDER_99' && item.price > 99) return false;
      if (quickFilter === 'UNDER_149' && item.price > 149) return false;
      if (quickFilter === 'UNDER_199' && item.price > 199) return false;
      if (quickFilter === 'BEST_RATED' && item.rating < 4.5) return false;
      if (quickFilter === 'VEG' && !item.isVeg) return false;
      if (quickFilter === 'COMBO' && !item.isCombo) return false;
      if (quickFilter === 'LATE_NIGHT' && !item.isLateNight) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.restaurantName.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });

    if (sortBy === 'PRICE_ASC') return [...list].sort((a, b) => a.price - b.price);
    if (sortBy === 'RATING') return [...list].sort((a, b) => b.rating - a.rating);
    return list;
  }, [activeRestaurantIds, ecosystem.menuItems, quickFilter, searchQuery, selectedCategory, sortBy]);

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Header & Search */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#FC4C02]">
            Food Discovery · Seeded Demonstration Catalog
          </p>
          <h1 className="font-display text-3xl font-extrabold text-[#242424] mt-1">
            {restaurantsOnly ? 'Campus Restaurant Partners' : `Explore Meals Near ${selectedCampus.collegeName}`}
          </h1>
          <p className="text-sm text-[#686868] mt-1">
            Showing illustrative demo restaurant prices, delivery estimates, and student discounts.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
          <div className="flex items-center gap-2 bg-white px-4 py-2.5 rounded-xl border border-black/10 sm:w-80">
            <Search size={16} className="text-[#686868] shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search biryani, dosa, momos..."
              className="w-full text-sm focus:outline-none"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="text-xs font-semibold text-[#686868] hover:text-[#242424] cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {!restaurantsOnly && (
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'POPULAR' | 'PRICE_ASC' | 'RATING')}
              className="px-3.5 py-2.5 rounded-xl bg-white border border-black/10 text-sm font-semibold focus:outline-none cursor-pointer"
            >
              <option value="POPULAR">Sort: Recommended</option>
              <option value="PRICE_ASC">Price: Low to High</option>
              <option value="RATING">Rating: High to Low</option>
            </select>
          )}
        </div>
      </div>

      {/* Recently Viewed Quick Reorder */}
      {!restaurantsOnly && recentlyViewedIds.length > 0 && (
        <div>
          <h2 className="font-display text-lg font-bold text-[#242424] mb-3">Recently Viewed</h2>
          <div className="flex gap-3 overflow-x-auto pb-1">
            {recentlyViewedIds
              .map((id) => ecosystem.menuItems.find((m) => m.id === id))
              .filter((m): m is NonNullable<typeof m> => Boolean(m))
              .map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(`/food/${item.id}`)}
                  className="shrink-0 flex items-center gap-3 bg-white rounded-2xl p-2.5 pr-4 border border-black/8 shadow-xs hover:border-[#FC4C02]/40 transition-colors cursor-pointer text-left"
                >
                  <DishVisual item={item} className="w-12 h-12 rounded-xl shrink-0" />
                  <div>
                    <p className="text-xs font-bold text-[#242424] truncate max-w-[140px]">{item.name}</p>
                    <p className="text-[11px] text-[#686868] tabular-nums">₹{item.price} · ★ {item.rating}</p>
                  </div>
                </button>
              ))}
          </div>
        </div>
      )}

      {/* Restaurants Strip */}
      <div>
        <h2 className="font-display text-xl font-bold text-[#242424] mb-4">
          Partner Kitchens ({filteredRestaurants.length})
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredRestaurants.map((rest) => (
            <div
              key={rest.id}
              onClick={() => navigate(`/restaurants/${rest.id}`)}
              className="group bg-white rounded-[22px] overflow-hidden border border-black/5 shadow-sm hover:shadow-md transition-all cursor-pointer"
            >
              <div className="h-40 overflow-hidden bg-[#FFF0E8]">
                <img
                  src={rest.imageUrl}
                  alt={rest.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </div>
              <div className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-bold text-base text-[#242424] truncate">{rest.name}</h3>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[#16A36A] tabular-nums shrink-0">
                    <Star size={12} className="fill-[#16A36A]" /> {rest.rating}
                  </span>
                </div>
                <p className="text-xs text-[#686868] mt-1 truncate">
                  {rest.cuisines.join(' · ')} · {rest.deliveryEstimate}
                </p>
                <p className="text-xs font-semibold text-[#FC4C02] mt-2">{rest.studentOfferBadge}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Quick Budget & Diet Filters + Dish Catalog */}
      {!restaurantsOnly && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            {quickFilters.map((f) => (
              <button
                key={f.id}
                onClick={() => setQuickFilter(f.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  quickFilter === f.id
                    ? 'bg-[#FC4C02] text-white'
                    : 'bg-white text-[#242424] border border-black/8 hover:bg-[#FFF0E8]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-[#242424] text-white'
                    : 'bg-black/5 text-[#686868] hover:text-[#242424]'
                }`}
              >
                {cat === 'ALL' ? 'All Categories' : cat}
              </button>
            ))}
          </div>

          {filteredItems.length === 0 ? (
            <div className="bg-white rounded-[22px] p-10 text-center border border-black/5">
              <p className="font-bold text-base text-[#242424]">No matching dishes found</p>
              <p className="text-sm text-[#686868] mt-1">
                Try clearing your filters or searching another Indian student favorite.
              </p>
              <button
                onClick={() => {
                  setSelectedCategory('ALL');
                  setQuickFilter('ALL');
                  setSearchQuery('');
                }}
                className="mt-4 px-4 py-2 rounded-xl bg-[#FC4C02] text-white text-xs font-bold cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {filteredItems.map((item) => {
                const inCart = cart.find((c) => c.menuItem.id === item.id);
                return (
                  <div
                    key={item.id}
                    className="group bg-white rounded-[22px] overflow-hidden border border-black/5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
                  >
                    <div onClick={() => navigate(`/food/${item.id}`)} className="cursor-pointer">
                      <DishVisual item={item} className="h-40 w-full" />
                      <div className="p-4">
                        <div className="flex items-center justify-between text-xs text-[#686868] mb-1">
                          <span className="font-semibold flex items-center gap-1.5">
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
                          <span className="font-semibold text-[#242424] flex items-center gap-1 tabular-nums">
                            <Star size={12} className="fill-[#16A36A] text-[#16A36A]" /> {item.rating}
                          </span>
                        </div>
                        <h3 className="font-bold text-base text-[#242424] line-clamp-1">{item.name}</h3>
                        <p className="text-xs text-[#686868] mt-0.5 line-clamp-1">{item.restaurantName}</p>
                        <p className="text-xs text-[#686868] mt-1.5 line-clamp-2 leading-relaxed">
                          {item.description}
                        </p>
                        <p className="text-[11px] font-semibold text-[#16A36A] mt-2">
                          ₹40 delivery · splits equally per slot
                        </p>
                      </div>
                    </div>

                    <div className="px-4 pb-4 flex items-center justify-between gap-2">
                      <div className="tabular-nums">
                        <span className="text-base font-extrabold text-[#242424]">₹{item.price}</span>
                        <span className="text-xs text-[#686868] line-through ml-1.5">₹{item.originalPrice}</span>
                      </div>
                      {!item.isAvailable ? (
                        <span className="text-xs font-semibold text-[#686868]">Unavailable</span>
                      ) : inCart ? (
                        <div className="inline-flex items-center gap-2 bg-[#FC4C02] text-white rounded-xl px-2 py-1 text-xs font-bold tabular-nums">
                          <button
                            onClick={() => updateCartQty(item.id, inCart.quantity - 1)}
                            className="p-0.5 cursor-pointer"
                            aria-label="Decrease quantity"
                          >
                            <Minus size={13} />
                          </button>
                          <span>{inCart.quantity}</span>
                          <button
                            onClick={() => updateCartQty(item.id, inCart.quantity + 1)}
                            className="p-0.5 cursor-pointer"
                            aria-label="Increase quantity"
                          >
                            <Plus size={13} />
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => addToCart(item)}
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-[#FFF0E8] hover:bg-[#FC4C02] text-[#FC4C02] hover:text-white text-xs font-bold transition-colors cursor-pointer"
                        >
                          <Plus size={14} /> Add
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {cartCount > 0 && (
        <div className="sticky bottom-16 md:bottom-4 z-30 bg-[#242424] text-white rounded-2xl px-5 py-3.5 shadow-xl flex items-center justify-between gap-4">
          <div className="text-xs sm:text-sm tabular-nums">
            <span className="font-extrabold">{cartCount} item{cartCount > 1 ? 's' : ''}</span>
            <span className="text-white/70 mx-2">·</span>
            <span className="font-extrabold text-[#FF8A54]">₹{cartSubtotal}</span>
            <span className="hidden sm:inline text-white/70 ml-2">plus student coupons at checkout</span>
          </div>
          <button
            onClick={() => navigate('/cart')}
            className="px-4 py-2 rounded-xl bg-[#FC4C02] hover:bg-[#E9440A] text-white text-xs font-bold whitespace-nowrap cursor-pointer"
          >
            View Cart &amp; Checkout →
          </button>
        </div>
      )}
    </div>
  );
};

export const RestaurantDetailPage: React.FC<{ restaurantId: string }> = ({ restaurantId }) => {
  const { ecosystem, navigate, addToCart, cart, updateCartQty, reportFoodReview } = useApp();
  const [vegOnly, setVegOnly] = useState(false);

  const restaurant = ecosystem.restaurants.find((r) => r.id === restaurantId);
  if (!restaurant) {
    return (
      <div className="max-w-[720px] mx-auto px-4 sm:px-6 py-16 text-center">
        <div className="bg-white rounded-[26px] p-10 border border-black/5 shadow-sm space-y-4">
          <h1 className="font-display text-2xl font-extrabold text-[#242424]">Restaurant not found</h1>
          <p className="text-sm text-[#686868]">The requested kitchen may have been removed or is unavailable.</p>
          <button
            onClick={() => navigate('/restaurants')}
            className="px-5 py-2.5 rounded-xl bg-[#FC4C02] text-white text-sm font-bold cursor-pointer"
          >
            Browse Partner Kitchens
          </button>
        </div>
      </div>
    );
  }
  const items = ecosystem.menuItems.filter(
    (m) => m.restaurantId === restaurant.id && (!vegOnly || m.isVeg)
  );
  const restReviews = (ecosystem.reviews || []).filter(
    (r) => r.restaurantId === restaurant.id && r.moderationStatus === 'VISIBLE'
  );

  return (
    <div className="max-w-[1040px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      <button
        onClick={() => navigate('/discover')}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#686868] hover:text-[#242424] cursor-pointer"
      >
        <ArrowLeft size={16} /> Back to Food Discovery
      </button>

      <div className="bg-white rounded-[26px] overflow-hidden border border-black/5 shadow-sm grid grid-cols-1 md:grid-cols-12 items-stretch">
        <div className="md:col-span-5 h-56 md:h-auto bg-[#FFF0E8]">
          <img
            src={restaurant.imageUrl}
            alt={restaurant.name}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#FC4C02]">
              {restaurant.studentOfferBadge}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#242424] mt-1">
              {restaurant.name}
            </h1>
            <p className="text-sm text-[#686868] mt-1.5">{restaurant.tagline}</p>
            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-[#242424] mt-4 tabular-nums">
              <span className="flex items-center gap-1 text-[#16A36A]">
                <Star size={14} className="fill-[#16A36A]" /> {restaurant.rating} ({restaurant.reviewCount}+ ratings)
              </span>
              <span>·</span>
              <span>{restaurant.deliveryEstimate}</span>
              {restaurant.operatingHours && (
                <>
                  <span>·</span>
                  <span>Hours: {restaurant.operatingHours}</span>
                </>
              )}
              <span>·</span>
              <span>₹{restaurant.priceForTwo} for two (est.)</span>
            </div>
          </div>

          <div className="mt-6 flex items-center justify-between pt-4 border-t border-black/8">
            <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={vegOnly}
                onChange={(e) => setVegOnly(e.target.checked)}
                className="accent-[#16A36A] w-4 h-4"
              />
              Pure Veg Items Only
            </label>
            <button
              onClick={() => navigate('/cart')}
              className="text-xs font-bold text-[#FC4C02] hover:underline cursor-pointer"
            >
              View Cart →
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <h2 className="font-display text-xl font-bold text-[#242424]">Menu ({items.length} items)</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map((item) => {
            const inCart = cart.find((c) => c.menuItem.id === item.id);
            return (
              <div
                key={item.id}
                className="bg-white rounded-[20px] p-4 border border-black/5 shadow-sm flex gap-4 justify-between"
              >
                <div onClick={() => navigate(`/food/${item.id}`)} className="flex-1 cursor-pointer">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <span className={item.isVeg ? 'text-[#16A36A]' : 'text-[#DC2626]'}>
                      {item.isVeg ? 'Veg' : 'Non-Veg'}
                    </span>
                    <span className="text-[#686868]">· {item.category}</span>
                    <span className="text-[#686868] tabular-nums">· ★ {item.rating}</span>
                  </div>
                  <h3 className="font-bold text-base text-[#242424] mt-1">{item.name}</h3>
                  <p className="text-xs text-[#686868] mt-1 line-clamp-2">{item.description}</p>
                  <div className="mt-2.5 flex items-baseline gap-2 tabular-nums">
                    <span className="font-extrabold text-base">₹{item.price}</span>
                    <span className="text-xs text-[#686868] line-through">₹{item.originalPrice}</span>
                  </div>
                </div>
                <div className="flex flex-col items-end justify-between shrink-0">
                  <DishVisual item={item} className="w-24 h-20 rounded-xl" />
                  {!item.isAvailable ? (
                    <span className="text-xs font-semibold text-[#686868]">Sold out</span>
                  ) : inCart ? (
                    <div className="inline-flex items-center gap-2 bg-[#FC4C02] text-white rounded-xl px-2.5 py-1 text-xs font-bold tabular-nums">
                      <button onClick={() => updateCartQty(item.id, inCart.quantity - 1)} className="cursor-pointer">
                        <Minus size={13} />
                      </button>
                      <span>{inCart.quantity}</span>
                      <button onClick={() => updateCartQty(item.id, inCart.quantity + 1)} className="cursor-pointer">
                        <Plus size={13} />
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => addToCart(item)}
                      className="px-4 py-1.5 rounded-xl bg-[#FFF0E8] hover:bg-[#FC4C02] text-[#FC4C02] hover:text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      + Add
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Verified Customer Reviews for Restaurant */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-[#242424]">
            Student Reviews ({restReviews.length})
          </h2>
          <span className="text-xs font-semibold text-[#686868]">
            Verified delivered orders only
          </span>
        </div>
        {restReviews.length === 0 ? (
          <div className="bg-white rounded-[20px] p-6 border border-black/5 text-sm text-[#686868]">
            No student reviews yet for {restaurant.name}. Place and deliver an order to leave the first rating!
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {restReviews.map((rev) => (
              <div key={rev.id} className="bg-white rounded-[20px] p-5 border border-black/5 shadow-sm space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-sm text-[#242424]">{rev.userName}</p>
                    <p className="text-[11px] font-semibold text-[#FC4C02]">
                      {rev.dishName} {rev.isSimulatedDemo ? '· Demo Record' : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-[#ECFDF5] text-[#16A36A] text-xs font-extrabold tabular-nums">
                      ★ {rev.rating}.0
                    </span>
                    <button
                      type="button"
                      title="Report inappropriate review"
                      onClick={() => void reportFoodReview(rev.id, 'Reported by campus student')}
                      className="text-[#686868] hover:text-red-600 cursor-pointer"
                    >
                      <Flag size={13} />
                    </button>
                  </div>
                </div>
                <p className="text-xs text-[#242424] leading-relaxed">{rev.comment}</p>
                {rev.photoUrl && (
                  <img
                    src={rev.photoUrl}
                    alt={`${rev.dishName} review`}
                    className="w-28 h-20 object-cover rounded-xl border border-black/5"
                  />
                )}
                {rev.partnerReply && (
                  <div className="p-3 rounded-xl bg-[#FFF8F4] border-l-2 border-[#FC4C02] text-xs">
                    <p className="font-bold text-[#FC4C02]">Kitchen Response</p>
                    <p className="text-[#242424] mt-0.5">{rev.partnerReply}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const FoodDetailPage: React.FC<{ itemId: string }> = ({ itemId }) => {
  const { ecosystem, navigate, addToCart, recordRecentlyViewed, reportFoodReview } = useApp();
  const [qty, setQty] = useState(1);
  const [selectedAddons, setSelectedAddons] = useState<MenuAddon[]>([]);

  useEffect(() => {
    setQty(1);
    setSelectedAddons([]);
    recordRecentlyViewed(itemId);
  }, [itemId, recordRecentlyViewed]);

  const item = ecosystem.menuItems.find((m) => m.id === itemId);
  if (!item) {
    return (
      <div className="max-w-[720px] mx-auto px-4 sm:px-6 py-16 text-center">
        <div className="bg-white rounded-[26px] p-10 border border-black/5 shadow-sm space-y-4">
          <h1 className="font-display text-2xl font-extrabold text-[#242424]">Dish not found</h1>
          <p className="text-sm text-[#686868]">This menu item is no longer listed on the campus menu.</p>
          <button
            onClick={() => navigate('/discover')}
            className="px-5 py-2.5 rounded-xl bg-[#FC4C02] text-white text-sm font-bold cursor-pointer"
          >
            Back to Food Discovery
          </button>
        </div>
      </div>
    );
  }

  const dishReviews = (ecosystem.reviews || []).filter(
    (r) => r.menuItemId === item.id && r.moderationStatus === 'VISIBLE'
  );
  const addonUnitCost = selectedAddons.reduce((s, a) => s + a.price, 0);
  const toggleAddon = (addon: MenuAddon) => {
    setSelectedAddons((prev) =>
      prev.some((a) => a.id === addon.id) ? prev.filter((a) => a.id !== addon.id) : [...prev, addon]
    );
  };

  return (
    <div className="max-w-[920px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <button
        onClick={() => navigate('/discover')}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#686868] hover:text-[#242424] cursor-pointer"
      >
        <ArrowLeft size={16} /> Back to Food Discovery
      </button>

      <div className="bg-white rounded-[26px] overflow-hidden border border-black/5 shadow-sm grid grid-cols-1 md:grid-cols-12 items-stretch">
        <div className="md:col-span-6">
          <DishVisual item={item} className="h-72 md:h-full w-full" />
        </div>
        <div className="md:col-span-6 p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#FC4C02]">
              {item.category} · {item.isVeg ? 'Vegetarian' : 'Non-Veg'} {item.studentTag ? `· ${item.studentTag}` : ''}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#242424] mt-1">
              {item.name}
            </h1>
            <button
              onClick={() => navigate(`/restaurants/${item.restaurantId}`)}
              className="text-sm font-semibold text-[#FC4C02] hover:underline mt-1 cursor-pointer"
            >
              {item.restaurantName} →
            </button>
            <p className="text-sm text-[#686868] mt-3 leading-relaxed">{item.description}</p>

            <div className="grid grid-cols-3 gap-3 mt-5 text-xs tabular-nums">
              <div className="p-3 rounded-xl bg-[#FFF8F4]">
                <p className="text-[#686868]">Rating</p>
                <p className="font-bold text-sm mt-0.5">★ {item.rating}</p>
              </div>
              <div className="p-3 rounded-xl bg-[#FFF8F4]">
                <p className="text-[#686868]">Prep (Demo)</p>
                <p className="font-bold text-sm mt-0.5">{item.prepMinutes} mins</p>
              </div>
              <div className="p-3 rounded-xl bg-[#FFF8F4]">
                <p className="text-[#686868]">Calories</p>
                <p className="font-bold text-sm mt-0.5">{item.calories} kcal</p>
              </div>
            </div>

            {item.addons && item.addons.length > 0 && (
              <div className="mt-4 pt-4 border-t border-black/8 space-y-2">
                <p className="text-xs font-bold text-[#242424]">Optional Add-ons</p>
                <div className="flex flex-wrap gap-2">
                  {item.addons.map((addon) => {
                    const active = selectedAddons.some((a) => a.id === addon.id);
                    return (
                      <button
                        type="button"
                        key={addon.id}
                        onClick={() => toggleAddon(addon)}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#FFF0E8] border-[#FC4C02] text-[#FC4C02]'
                            : 'bg-[#FFF8F4] border-black/10 text-[#242424]'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}
                        {addon.name} (+₹{addon.price})
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="mt-6 pt-5 border-t border-black/8 space-y-2">
            <div className="flex items-center justify-between gap-4">
              <div className="tabular-nums">
                <span className="text-2xl font-extrabold text-[#242424]">
                  ₹{(item.price + addonUnitCost) * qty}
                </span>
                <span className="text-xs text-[#686868] line-through ml-2">
                  ₹{(item.originalPrice + addonUnitCost) * qty}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <div className="inline-flex items-center gap-2 bg-[#FFF8F4] border border-black/10 rounded-xl px-3 py-2 text-sm font-bold tabular-nums">
                  <button onClick={() => setQty((q) => Math.max(1, q - 1))} className="cursor-pointer">
                    <Minus size={15} />
                  </button>
                  <span>{qty}</span>
                  <button onClick={() => setQty((q) => Math.min(10, q + 1))} className="cursor-pointer">
                    <Plus size={15} />
                  </button>
                </div>
                <button
                  disabled={!item.isAvailable}
                  onClick={() => {
                    addToCart(item, qty, selectedAddons);
                    navigate('/cart');
                  }}
                  className="px-5 py-2.5 rounded-xl bg-[#FC4C02] hover:bg-[#E9440A] text-white text-sm font-bold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {item.isAvailable ? 'Add to Cart' : 'Unavailable'}
                </button>
              </div>
            </div>
            <p className="text-xs font-medium text-[#16A36A]">
              + ₹40 delivery charge (automatically splits equally if other students join the same slot)
            </p>
          </div>
        </div>
      </div>

      {/* Customer Reviews for This Dish */}
      <div className="bg-white rounded-[24px] p-6 border border-black/5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-[#242424]">
            Customer Ratings &amp; Reviews ({dishReviews.length})
          </h2>
          <span className="text-xs font-bold text-[#16A36A] tabular-nums">
            ★ {item.rating} Average · Verified Deliveries Only
          </span>
        </div>
        {dishReviews.length === 0 ? (
          <p className="text-xs text-[#686868]">
            No dish-specific reviews yet. Order and mark as delivered to leave the first 5-star rating!
          </p>
        ) : (
          <div className="divide-y divide-black/5">
            {dishReviews.map((rev) => (
              <div key={rev.id} className="py-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-bold text-[#242424]">{rev.userName}</span>
                    {rev.isSimulatedDemo && (
                      <span className="px-2 py-0.5 rounded-full bg-black/5 text-[10px] text-[#686868]">
                        Demo Record
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-lg bg-[#ECFDF5] text-[#16A36A] text-xs font-extrabold tabular-nums">
                      ★ {rev.rating}.0
                    </span>
                    <button
                      type="button"
                      onClick={() => void reportFoodReview(rev.id, 'Flagged on dish page')}
                      className="text-[#686868] hover:text-red-600 cursor-pointer"
                      title="Report review"
                    >
                      <Flag size={13} />
                    </button>
                  </div>
                </div>
                <p className="text-xs text-[#242424]">{rev.comment}</p>
                {rev.photoUrl && (
                  <img
                    src={rev.photoUrl}
                    alt={`${rev.dishName} customer photo`}
                    className="w-24 h-18 object-cover rounded-xl border border-black/5"
                  />
                )}
                {rev.partnerReply && (
                  <div className="p-2.5 rounded-xl bg-[#FFF8F4] text-xs border-l-2 border-[#FC4C02]">
                    <span className="font-bold text-[#FC4C02]">Partner Reply:</span> {rev.partnerReply}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Similar Dishes from Campus Catalog */}
      <div className="space-y-4">
        <h2 className="font-display text-lg font-bold text-[#242424]">More from {item.restaurantName}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {ecosystem.menuItems
            .filter((m) => m.restaurantId === item.restaurantId && m.id !== item.id && m.isAvailable)
            .slice(0, 3)
            .map((rel) => (
              <div
                key={rel.id}
                onClick={() => navigate(`/food/${rel.id}`)}
                className="bg-white rounded-2xl p-4 border border-black/5 shadow-xs hover:shadow-md transition-all cursor-pointer flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="font-bold text-sm text-[#242424] truncate">{rel.name}</p>
                  <p className="text-xs text-[#686868] tabular-nums">₹{rel.price} · ★ {rel.rating}</p>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    addToCart(rel, 1);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#FFF0E8] text-[#FC4C02] text-xs font-bold shrink-0 cursor-pointer"
                >
                  + Add
                </button>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
};

export const CartAndCheckoutPage: React.FC<{ isCheckout?: boolean }> = ({ isCheckout = false }) => {
  const {
    cart,
    cartSubtotal,
    updateCartQty,
    clearCart,
    validateCoupon,
    placeOrder,
    pendingCouponCode,
    setPendingCouponCode,
    currentUser,
    selectedCampus,
    ecosystem,
    navigate,
  } = useApp();

  const [couponInput, setCouponInput] = useState(pendingCouponCode || '');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount: number; message: string } | null>(null);
  const [fulfilmentMode, setFulfilmentMode] = useState<'PICKUP' | 'DELIVERY' | 'CRAVE_BATCH'>('DELIVERY');
  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'UPI_DEMO' | 'STUDENT_WALLET' | 'PAY_AT_PICKUP'>('UPI_DEMO');
  const [address, setAddress] = useState(
    selectedCampus.pickupHubs[0] || currentUser.hostelBlock || 'Main Campus Hub'
  );
  const [placing, setPlacing] = useState(false);

  const firstRestId = cart[0]?.menuItem.restaurantId;
  const distinctKitchens = new Set(cart.map((c) => c.menuItem.restaurantName)).size;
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
    .filter((s) => s.campusId === selectedCampus.id)
    .sort((a, b) => a.startHour - b.startHour);
  const campusBatches = (ecosystem.deliveryBatches || []).filter(
    (b) => b.campusId === selectedCampus.id
  );
  const isSlotDisabled = (slot: { isAvailable: boolean; expiresAt?: string }) =>
    !slot.isAvailable || (Boolean(slot.expiresAt) && new Date(slot.expiresAt!).getTime() <= Date.now());

  useEffect(() => {
    const firstValid = campusSlots.find((s) => !isSlotDisabled(s));
    if (!selectedSlotId || !campusSlots.some((s) => s.id === selectedSlotId && !isSlotDisabled(s))) {
      setSelectedSlotId(firstValid?.id || '');
    }
  }, [selectedCampus.id, campusSlots.length]);

  useEffect(() => {
    setAddress(
      fulfilmentMode === 'PICKUP'
        ? selectedCampus.pickupHubs[0] || 'Main Campus Hub'
        : currentUser.hostelBlock || selectedCampus.hostels[0] || 'Hostel Gate'
    );
  }, [selectedCampus.id, selectedCampus.pickupHubs, selectedCampus.hostels, currentUser.hostelBlock, fulfilmentMode]);

  useEffect(() => {
    if (pendingCouponCode && cartSubtotal > 0) {
      setCouponInput(pendingCouponCode);
      const res = validateCoupon(pendingCouponCode, cartSubtotal, firstRestId, cart);
      if (res.valid) {
        setAppliedCoupon({ code: pendingCouponCode.trim().toUpperCase(), discount: res.discount, message: res.message });
      } else {
        setAppliedCoupon({ code: '', discount: 0, message: res.message });
      }
      setPendingCouponCode('');
    }
  }, [pendingCouponCode, cartSubtotal, firstRestId, cart, validateCoupon, setPendingCouponCode]);

  useEffect(() => {
    if (appliedCoupon?.code && cartSubtotal > 0) {
      const res = validateCoupon(appliedCoupon.code, cartSubtotal, firstRestId, cart);
      if (res.valid) {
        if (res.discount !== appliedCoupon.discount) {
          setAppliedCoupon({ code: appliedCoupon.code, discount: res.discount, message: res.message });
        }
      } else {
        setAppliedCoupon({ code: '', discount: 0, message: res.message });
      }
    }
  }, [cart, cartSubtotal, firstRestId, appliedCoupon?.code, appliedCoupon?.discount, validateCoupon]);

  const handleApplyCoupon = () => {
    const res = validateCoupon(couponInput, cartSubtotal, firstRestId, cart);
    if (res.valid) {
      setAppliedCoupon({ code: couponInput.trim().toUpperCase(), discount: res.discount, message: res.message });
    } else {
      setAppliedCoupon({ code: '', discount: 0, message: res.message });
    }
  };

  const discountAmount = appliedCoupon?.code ? appliedCoupon.discount : 0;
  const isCraveBatchMode = fulfilmentMode === 'CRAVE_BATCH';
  const baseDeliveryFee = pricing.regularDeliveryFee || 40;
  const activeSlotPreview = selectedSlotId
    ? previewSlotSplitPricing({
        slotId: selectedSlotId,
        campusBatches,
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
  const deliveryFeeAmount = activeSlotPreview.deliveryFee;
  const deliverySavingsAmount = activeSlotPreview.savings;
  const finalTotal = Math.max(0, cartSubtotal - discountAmount) + deliveryFeeAmount;

  const handleConfirmOrder = async () => {
    setPlacing(true);
    await new Promise((r) => setTimeout(r, 400));
    const created = await placeOrder({
      fulfilmentType: fulfilmentMode === 'PICKUP' ? 'PICKUP' : 'DELIVERY',
      deliveryAddress: address,
      couponCode: appliedCoupon?.code || undefined,
      paymentMethod,
      campusCraveCoordinated: isCraveBatchMode || Boolean(selectedSlotId),
      deliverySlotId: selectedSlotId || undefined,
    });
    setPlacing(false);
    if (created) {
      navigate(`/orders/${created.id}`);
    }
  };

  if (cart.length === 0) {
    return (
      <div className="max-w-[720px] mx-auto px-4 sm:px-6 py-16 text-center">
        <div className="bg-white rounded-[26px] p-10 border border-black/5 shadow-sm">
          <div className="w-16 h-16 rounded-2xl bg-[#FFF0E8] text-[#FC4C02] flex items-center justify-center mx-auto mb-4">
            <ShoppingBag size={28} />
          </div>
          <h1 className="font-display text-2xl font-extrabold text-[#242424]">Your student cart is empty</h1>
          <p className="text-sm text-[#686868] mt-1.5">
            Discover affordable meals under ₹99 or join a Campus Crave group deal.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              onClick={() => navigate('/discover')}
              className="px-5 py-2.5 rounded-xl bg-[#FC4C02] text-white text-sm font-bold cursor-pointer"
            >
              Explore Food
            </button>
            <button
              onClick={() => navigate('/campus-crave')}
              className="px-5 py-2.5 rounded-xl bg-[#FFF0E8] text-[#FC4C02] text-sm font-bold cursor-pointer"
            >
              View Campus Crave
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1080px] mx-auto px-4 sm:px-6 py-8">
      <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#242424] mb-6">
        {isCheckout ? 'Simulated Demo Checkout' : 'Your Student Cart'}
      </h1>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white rounded-[24px] p-6 border border-black/5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-base text-[#242424]">Items ({cart.length})</h2>
              <button
                onClick={clearCart}
                className="text-xs font-semibold text-[#686868] hover:text-red-600 inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 size={14} /> Clear
              </button>
            </div>
            <div className="divide-y divide-black/5">
              {cart.map((c) => {
                const addonCost = (c.selectedAddons || []).reduce((s, a) => s + a.price, 0);
                const unitPrice = c.menuItem.price + addonCost;
                return (
                  <div key={c.menuItem.id} className="py-3.5 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-[#242424] truncate">{c.menuItem.name}</p>
                      <p className="text-xs text-[#686868]">
                        {c.menuItem.restaurantName} · ₹{unitPrice}
                        {c.selectedAddons && c.selectedAddons.length > 0
                          ? ` (${c.selectedAddons.map((a) => a.name).join(', ')})`
                          : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <div className="inline-flex items-center gap-2 bg-[#FFF8F4] border border-black/10 rounded-xl px-2.5 py-1 text-xs font-bold tabular-nums">
                        <button onClick={() => updateCartQty(c.menuItem.id, c.quantity - 1)} className="cursor-pointer">
                          <Minus size={13} />
                        </button>
                        <span>{c.quantity}</span>
                        <button onClick={() => updateCartQty(c.menuItem.id, c.quantity + 1)} className="cursor-pointer">
                          <Plus size={13} />
                        </button>
                      </div>
                      <span className="font-extrabold text-sm tabular-nums w-14 text-right">
                        ₹{unitPrice * c.quantity}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Fulfilment & Address */}
          <div className="bg-white rounded-[24px] p-6 border border-black/5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-base text-[#242424]">Campus Fulfilment</h2>
              {distinctKitchens > 1 && (
                <span className="text-[11px] font-semibold text-[#FC4C02]">
                  {distinctKitchens} kitchens · split automatically per restaurant
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => {
                  setFulfilmentMode('DELIVERY');
                  setAddress(currentUser.hostelBlock || selectedCampus.hostels[0] || 'Hostel Gate');
                }}
                className={`p-3 rounded-xl border text-left text-xs font-bold cursor-pointer ${
                  fulfilmentMode === 'DELIVERY'
                    ? 'bg-[#FFF0E8] border-[#FC4C02] text-[#FC4C02]'
                    : 'bg-[#FFF8F4] border-black/8 text-[#242424]'
                }`}
              >
                Hostel Gate Slot Delivery (₹{baseDeliveryFee} split equally)
              </button>
              <button
                type="button"
                onClick={() => {
                  setFulfilmentMode('CRAVE_BATCH');
                  setAddress(currentUser.hostelBlock || selectedCampus.hostels[0] || 'Hostel Gate');
                }}
                className={`p-3 rounded-xl border text-left text-xs font-bold cursor-pointer ${
                  fulfilmentMode === 'CRAVE_BATCH'
                    ? 'bg-[#FFF0E8] border-[#FC4C02] text-[#FC4C02]'
                    : 'bg-[#FFF8F4] border-black/8 text-[#242424]'
                }`}
              >
                Campus Crave Smart Batch (Split ₹{baseDeliveryFee} per slot)
              </button>
              <button
                type="button"
                onClick={() => {
                  setFulfilmentMode('PICKUP');
                  setAddress(selectedCampus.pickupHubs[0] || 'Main Campus Hub');
                }}
                className={`p-3 rounded-xl border text-left text-xs font-bold cursor-pointer ${
                  fulfilmentMode === 'PICKUP'
                    ? 'bg-[#FFF0E8] border-[#FC4C02] text-[#FC4C02]'
                    : 'bg-[#FFF8F4] border-black/8 text-[#242424]'
                }`}
              >
                Campus Hub Slot Drop (Split ₹{baseDeliveryFee} per slot)
              </button>
            </div>
            {campusSlots.length > 0 && (
              <div className="bg-[#FFF8F4] rounded-2xl p-4 border border-[#FC4C02]/20 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-[#242424]">
                      Select Delivery Slot ({selectedCampus.collegeName})
                    </p>
                    <p className="text-[11px] text-[#686868]">
                      Base ₹{baseDeliveryFee} delivery charge splits equally across students who order in the same slot (max 10/batch).
                    </p>
                  </div>
                  <span className="text-[11px] font-bold text-[#16A36A] bg-[#ECFDF5] px-2.5 py-1 rounded-full">
                    Equal Slot Split
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {campusSlots.map((slot) => {
                    const disabled = isSlotDisabled(slot);
                    const slotPreview = previewSlotSplitPricing({
                      slotId: slot.id,
                      campusBatches,
                      baseFee: baseDeliveryFee,
                    });
                    const batchNum = slotPreview.openBatch ? slotPreview.openBatch.batchNumber : 1;
                    const currOrders = slotPreview.openBatch ? slotPreview.openBatch.orderCount : 0;

                    return (
                      <button
                        key={slot.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => setSelectedSlotId(slot.id)}
                        className={`p-3 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                          selectedSlotId === slot.id
                            ? 'bg-white border-[#FC4C02] ring-1 ring-[#FC4C02]'
                            : 'bg-white/80 border-black/10 hover:border-[#FC4C02]/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-[#242424]">{slot.label}</span>
                          <span className="text-[11px] font-bold text-[#FC4C02] tabular-nums">
                            {slotPreview.alreadyInOpenBatch
                              ? '₹0 extra (in batch)'
                              : `₹${slotPreview.deliveryFee} delivery`}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#686868] mt-1 tabular-nums">
                          {disabled
                            ? 'Slot expired / unavailable'
                            : slotPreview.existingStudents > 0
                              ? `${slotPreview.existingStudents} student${slotPreview.existingStudents > 1 ? 's' : ''} in Batch #${batchNum} (${currOrders}/10) · Splits to ₹${slotPreview.deliveryFee}`
                              : `Batch #${batchNum} (0/10) · ₹${baseDeliveryFee} solo (₹20 if 1 more joins)`}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-[#686868] mb-1">
                {fulfilmentMode === 'PICKUP' ? 'Select Campus Pickup Hub' : 'Hostel Block / Drop Point'}
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-black/15 text-sm focus:outline-none focus:border-[#FC4C02]"
              />
            </div>
          </div>

          {/* Simulated Payment Method Selector */}
          <div className="bg-white rounded-[24px] p-6 border border-black/5 shadow-sm space-y-3">
            <h2 className="font-bold text-base text-[#242424]">Simulated Payment Method</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {[
                { id: 'UPI_DEMO' as const, label: 'UPI Demo (GPay / PhonePe)', icon: Smartphone },
                { id: 'STUDENT_WALLET' as const, label: 'Student Pass Wallet', icon: Wallet },
                { id: 'PAY_AT_PICKUP' as const, label: 'Pay at Campus Hub', icon: CreditCard },
              ].map((pm) => {
                const Icon = pm.icon;
                return (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setPaymentMethod(pm.id)}
                    className={`p-3 rounded-xl border text-left text-xs font-bold flex items-center gap-2 cursor-pointer ${
                      paymentMethod === pm.id
                        ? 'bg-[#FFF0E8] border-[#FC4C02] text-[#FC4C02]'
                        : 'bg-[#FFF8F4] border-black/8 text-[#242424]'
                    }`}
                  >
                    <Icon size={15} className="shrink-0" />
                    <span>{pm.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Summary & Coupons */}
        <div className="lg:col-span-5 bg-white rounded-[24px] p-6 border border-black/5 shadow-sm space-y-5">
          <div>
            <h2 className="font-bold text-base text-[#242424] flex items-center gap-2">
              <TicketPercent size={18} className="text-[#FC4C02]" /> Student Coupon Wallet
            </h2>
            <div className="mt-3 flex gap-2">
              <input
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                placeholder="Enter code (e.g. CAMPUS30)"
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-black/15 text-sm font-mono-num uppercase focus:outline-none focus:border-[#FC4C02]"
              />
              <button
                onClick={handleApplyCoupon}
                className="px-4 py-2.5 rounded-xl bg-[#242424] text-white text-xs font-bold cursor-pointer"
              >
                Apply
              </button>
            </div>
            {appliedCoupon && (
              <p
                className={`text-xs font-semibold mt-2 ${
                  appliedCoupon.code ? 'text-[#16A36A]' : 'text-red-600'
                }`}
              >
                {appliedCoupon.message}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {ecosystem.coupons.slice(0, 4).map((cp) => (
                <button
                  key={cp.id}
                  onClick={() => setCouponInput(cp.code)}
                  className="text-[11px] font-mono-num font-bold px-2.5 py-1 rounded-lg bg-[#FFF8F4] hover:bg-[#FFF0E8] text-[#FC4C02] border border-[#FC4C02]/20 cursor-pointer"
                >
                  {cp.code}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-black/8 pt-4 space-y-2 text-sm tabular-nums">
            <div className="flex justify-between text-[#686868]">
              <span>Item Subtotal</span>
              <span>₹{cartSubtotal}</span>
            </div>
            <div className="flex justify-between text-[#16A36A]">
              <span>Student Discount</span>
              <span>−₹{discountAmount}</span>
            </div>
            <div className="flex justify-between text-[#686868]">
              <span>Base Delivery Charge</span>
              <span className={deliveryFeeAmount < baseDeliveryFee ? 'line-through' : ''}>
                ₹{baseDeliveryFee}
              </span>
            </div>
            <div className="flex justify-between text-[#242424] font-semibold">
              <span>
                {activeSlotPreview.alreadyInOpenBatch
                  ? `Delivery Fee (Already split in Batch #${activeSlotPreview.openBatch?.batchNumber})`
                  : activeSlotPreview.projectedStudents > 1
                    ? `Split Delivery Charge (÷ ${activeSlotPreview.projectedStudents} students)`
                    : 'Delivery Charge (1 student in slot)'}
              </span>
              <span>₹{deliveryFeeAmount}</span>
            </div>
            {deliverySavingsAmount > 0 && (
              <div className="flex justify-between text-[#16A36A] font-bold">
                <span>Slot Split Savings</span>
                <span>₹{deliverySavingsAmount}</span>
              </div>
            )}
            <div className="flex justify-between font-extrabold text-lg text-[#242424] pt-2 border-t border-black/8">
              <span>Final Payable</span>
              <span>₹{finalTotal}</span>
            </div>
          </div>

          <p className="text-[11px] text-[#686868] bg-[#FFF8F4] p-3 rounded-xl leading-relaxed">
            {activeSlotPreview.projectedStudents > 1
              ? `Equal Slot Split: ₹${baseDeliveryFee} delivery charge is split equally across ${activeSlotPreview.projectedStudents} students in this slot (${pricingLabel}).`
              : `Every order carries a ₹${baseDeliveryFee} base delivery charge. If another student orders in this same slot, the charge splits equally (₹20 each for 2, ₹13 for 3, ₹10 for 4) and earlier orders automatically update!`}
          </p>

          <button
            onClick={() => void handleConfirmOrder()}
            disabled={placing || (isCraveBatchMode && !selectedSlotId)}
            className="w-full py-3.5 rounded-xl bg-[#FC4C02] hover:bg-[#E9440A] text-white font-bold text-sm transition-colors cursor-pointer disabled:opacity-60"
          >
            {placing ? 'Placing Demo Order...' : `Place Demo Order · ₹${finalTotal}`}
          </button>
        </div>
      </div>
    </div>
  );
};

export const OrdersPage: React.FC<{ orderId?: string }> = ({ orderId }) => {
  const {
    ecosystem,
    currentUser,
    addToCart,
    cancelOrder,
    submitFoodReview,
    editFoodReview,
    navigate,
  } = useApp();
  const [filterTab, setFilterTab] = useState<'ALL' | 'ACTIVE' | 'DELIVERED' | 'CANCELLED'>('ALL');
  const [ordersData, setOrdersData] = useState<Order[] | null>(null);
  const [detailOrder, setDetailOrder] = useState<Order | null>(null);
  const [loadingOrders, setLoadingOrders] = useState<boolean>(true);
  const [ordersError, setOrdersError] = useState<string>('');
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [reviewTarget, setReviewTarget] = useState<{
    orderId: string;
    menuItemId: string;
    dishName: string;
    restaurantName: string;
    existing?: FoodReview;
  } | null>(null);
  const [ratingVal, setRatingVal] = useState(5);
  const [restRatingVal, setRestRatingVal] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewPhotoUrl, setReviewPhotoUrl] = useState('');
  const [savingReview, setSavingReview] = useState(false);

  const openReviewModal = (
    ordId: string,
    menuItemId: string,
    dishName: string,
    restaurantName: string
  ) => {
    const existing = (ecosystem.reviews || []).find(
      (r) => r.orderId === ordId && r.menuItemId === menuItemId && r.userId === currentUser.id
    );
    setReviewTarget({ orderId: ordId, menuItemId, dishName, restaurantName, existing });
    setRatingVal(existing?.rating || 5);
    setRestRatingVal(existing?.restaurantRating || 5);
    setReviewComment(existing?.comment || '');
    setReviewPhotoUrl(existing?.photoUrl || '');
  };

  const handleReviewPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await uploadDishImage(file);
    setReviewPhotoUrl(url);
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget || reviewComment.trim().length < 4) return;
    setSavingReview(true);
    try {
      const saved = reviewTarget.existing
        ? await editFoodReview(reviewTarget.existing.id, {
            rating: ratingVal,
            restaurantRating: restRatingVal,
            comment: reviewComment.trim(),
            photoUrl: reviewPhotoUrl || undefined,
          })
        : await submitFoodReview({
            orderId: reviewTarget.orderId,
            menuItemId: reviewTarget.menuItemId,
            rating: ratingVal,
            restaurantRating: restRatingVal,
            comment: reviewComment.trim(),
            photoUrl: reviewPhotoUrl || undefined,
          });
      if (saved) setReviewTarget(null);
    } finally {
      setSavingReview(false);
    }
  };

  const renderReviewModal = () =>
    reviewTarget && (
      <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4">
        <form
          onSubmit={handleSubmitReview}
          className="bg-white rounded-[26px] p-6 max-w-md w-full shadow-2xl border border-black/10 space-y-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#FC4C02]">
                {reviewTarget.existing ? 'Edit Verified Review' : 'Rate Delivered Meal'}
              </p>
              <h3 className="font-display text-lg font-extrabold text-[#242424]">
                {reviewTarget.dishName}
              </h3>
              <p className="text-xs text-[#686868]">{reviewTarget.restaurantName}</p>
            </div>
            <button
              type="button"
              onClick={() => setReviewTarget(null)}
              className="text-xs font-bold text-[#686868] hover:text-[#242424] cursor-pointer"
            >
              Close
            </button>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#242424] mb-1.5">Dish Rating</label>
            <div className="flex gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  type="button"
                  key={star}
                  aria-label={`Rate dish ${star} stars`}
                  onClick={() => setRatingVal(star)}
                  className={`p-2 rounded-xl border cursor-pointer ${
                    ratingVal >= star
                      ? 'bg-[#FFF0E8] border-[#FC4C02] text-[#FC4C02]'
                      : 'bg-white border-black/10 text-[#686868]'
                  }`}
                >
                  <Star size={16} className={ratingVal >= star ? 'fill-[#FC4C02]' : ''} />
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#242424] mb-1.5">
              Optional Kitchen Rating
            </label>
            <div className="flex gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  type="button"
                  key={star}
                  onClick={() => setRestRatingVal(star)}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-bold cursor-pointer ${
                    restRatingVal >= star
                      ? 'bg-[#ECFDF5] border-[#16A36A] text-[#16A36A]'
                      : 'bg-white border-black/10 text-[#686868]'
                  }`}
                >
                  ★ {star}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#242424] mb-1">Written Feedback</label>
            <textarea
              required
              minLength={4}
              rows={3}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="How were taste, portion size, and packaging?"
              className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm focus:outline-none focus:border-[#FC4C02]"
            />
          </div>

          <div>
            <label className="inline-flex items-center gap-2 text-xs font-bold text-[#FC4C02] cursor-pointer">
              <Camera size={14} />
              <span>{reviewPhotoUrl ? 'Photo Attached (Change)' : 'Optional Food Photo'}</span>
              <input type="file" accept="image/*" onChange={handleReviewPhoto} className="hidden" />
            </label>
            {reviewPhotoUrl && (
              <img
                src={reviewPhotoUrl}
                alt="Review upload"
                className="mt-2 w-24 h-16 object-cover rounded-xl border border-black/10"
              />
            )}
          </div>

          <button
            type="submit"
            disabled={savingReview || reviewComment.trim().length < 4}
            className="w-full py-3 rounded-xl bg-[#FC4C02] hover:bg-[#E9440A] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
          >
            {savingReview
              ? 'Saving Review...'
              : reviewTarget.existing
              ? 'Update Verified Review'
              : 'Submit 5-Star Review (+15 pts)'}
          </button>
        </form>
      </div>
    );

  const fetchOrdersFromApi = async () => {
    setLoadingOrders(true);
    setOrdersError('');
    try {
      if (orderId) {
        const res = await apiClient.getOrderById(orderId);
        if (res.ok && res.data?.order) {
          setDetailOrder(res.data.order);
        } else {
          setDetailOrder(null);
          if (res.status !== 404) {
            setOrdersError(res.error || 'Could not load order details.');
          }
        }
      } else {
        const res = await apiClient.getOrders();
        if (res.ok && res.data) {
          setOrdersData(res.data.orders);
        } else {
          setOrdersError(res.error || 'Failed to fetch your orders.');
        }
      }
    } finally {
      setLoadingOrders(false);
    }
  };

  useEffect(() => {
    void fetchOrdersFromApi();
  }, [currentUser.id, orderId]);

  const myOrders = (ordersData ?? ecosystem.orders.filter((o) => o.userId === currentUser.id))
    .filter((o) => o.userId === currentUser.id);
  const activeCount = myOrders.filter(
    (o) => o.status === 'PLACED' || o.status === 'PREPARING' || o.status === 'READY_FOR_PICKUP'
  ).length;
  const deliveredCount = myOrders.filter((o) => o.status === 'DELIVERED').length;
  const cancelledCount = myOrders.filter((o) => o.status === 'CANCELLED').length;

  const filteredOrders = myOrders.filter((o) => {
    if (filterTab === 'ACTIVE') {
      return o.status === 'PLACED' || o.status === 'PREPARING' || o.status === 'READY_FOR_PICKUP';
    }
    if (filterTab === 'DELIVERED') return o.status === 'DELIVERED';
    if (filterTab === 'CANCELLED') return o.status === 'CANCELLED';
    return true;
  });

  const activeOrder = orderId
    ? detailOrder || ecosystem.orders.find((o) => o.id === orderId && o.userId === currentUser.id) || null
    : null;

  if (loadingOrders && ((orderId && !activeOrder) || (!orderId && ordersData === null))) {
    return (
      <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-14 space-y-4">
        <div className="bg-white rounded-[24px] p-8 border border-black/5 shadow-sm flex items-center justify-center gap-3 text-sm font-semibold text-[#686868]">
          <div className="w-5 h-5 rounded-full border-2 border-[#FC4C02] border-t-transparent animate-spin" />
          <span>Loading your orders...</span>
        </div>
      </div>
    );
  }

  if (ordersError && ((orderId && !activeOrder) || (!orderId && myOrders.length === 0))) {
    return (
      <div className="max-w-[720px] mx-auto px-4 sm:px-6 py-16 text-center">
        <div className="bg-white rounded-[26px] p-10 border border-red-200 shadow-sm space-y-4">
          <h1 className="font-display text-2xl font-extrabold text-[#242424]">Unable to load orders</h1>
          <p className="text-sm text-red-600">{ordersError}</p>
          <button
            onClick={() => void fetchOrdersFromApi()}
            className="px-5 py-2.5 rounded-xl bg-[#FC4C02] text-white text-sm font-bold cursor-pointer"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  if (orderId && !activeOrder) {
    return (
      <div className="max-w-[720px] mx-auto px-4 sm:px-6 py-16 text-center">
        <div className="bg-white rounded-[26px] p-10 border border-black/5 shadow-sm space-y-4">
          <h1 className="font-display text-2xl font-extrabold text-[#242424]">Order not found</h1>
          <p className="text-sm text-[#686868]">We could not find order #{orderId} in this session.</p>
          <button
            onClick={() => navigate('/orders')}
            className="px-5 py-2.5 rounded-xl bg-[#FC4C02] text-white text-sm font-bold cursor-pointer"
          >
            View All Orders
          </button>
        </div>
      </div>
    );
  }

  const handleReorder = (ordId: string) => {
    const target = myOrders.find((o) => o.id === ordId) || detailOrder;
    if (!target) return;
    target.items.forEach((oi) => {
      const menuMatch = ecosystem.menuItems.find((m) => m.id === oi.menuItemId);
      if (menuMatch) addToCart(menuMatch, oi.quantity);
    });
    navigate('/cart');
  };

  const handleCancelOrder = async (ordId: string) => {
    if (cancellingOrderId) return;
    setCancellingOrderId(ordId);
    try {
      const ok = await cancelOrder(ordId);
      if (ok) {
        setDetailOrder((prev) =>
          prev && prev.id === ordId
            ? { ...prev, status: 'CANCELLED', paymentStatus: 'SIMULATED_REFUNDED' }
            : prev
        );
        setOrdersData((prev) =>
          prev
            ? prev.map((o) =>
                o.id === ordId
                  ? { ...o, status: 'CANCELLED', paymentStatus: 'SIMULATED_REFUNDED' }
                  : o
              )
            : prev
        );
        await fetchOrdersFromApi();
      }
    } finally {
      setCancellingOrderId(null);
    }
  };

  if (activeOrder) {
    const steps = ['PLACED', 'PREPARING', 'READY_FOR_PICKUP', 'DELIVERED'] as const;
    const currentStepIdx = steps.indexOf(activeOrder.status as (typeof steps)[number]);
    const isCancelled = activeOrder.status === 'CANCELLED';
    const canCancel =
      activeOrder.status !== 'DELIVERED' && activeOrder.status !== 'CANCELLED';

    return (
      <div className="max-w-[760px] mx-auto px-4 sm:px-6 py-10 space-y-6">
        {renderReviewModal()}
        <button
          onClick={() => navigate('/orders')}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#686868] hover:text-[#242424] cursor-pointer"
        >
          <ArrowLeft size={16} /> Back to My Orders
        </button>
        <div className="bg-white rounded-[26px] p-6 sm:p-7 border border-black/5 shadow-sm">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#16A36A] flex items-center gap-1.5">
                <CheckCircle2 size={14} /> Simulated Order Receipt · #{activeOrder.id}
              </p>
              <h1 className="font-display text-2xl font-extrabold text-[#242424] mt-1">
                {activeOrder.restaurantName}
              </h1>
              <p className="text-xs text-[#686868] mt-0.5">
                Placed on{' '}
                {new Date(activeOrder.createdAt).toLocaleString('en-IN', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </p>
            </div>
            <span
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold ${
                isCancelled
                  ? 'bg-red-50 text-red-600'
                  : activeOrder.status === 'DELIVERED'
                    ? 'bg-[#ECFDF5] text-[#16A36A]'
                    : 'bg-[#FFF0E8] text-[#FC4C02]'
              }`}
            >
              {activeOrder.status.replace(/_/g, ' ')}
            </span>
          </div>

          <p className="text-xs text-[#686868] mt-2 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1">
              <Clock size={13} /> {activeOrder.fulfilmentType} · {activeOrder.deliveryAddress}
            </span>
            {activeOrder.paymentMethod && (
              <span>· Paid via {activeOrder.paymentMethod.replace(/_/g, ' ')}</span>
            )}
            {activeOrder.paymentStatus && (
              <span className="font-semibold text-[#16A36A]">({activeOrder.paymentStatus.replace(/_/g, ' ')})</span>
            )}
          </p>

          {(activeOrder.deliverySlotId || activeOrder.batchId || activeOrder.campusCraveCoordinated) && (
            <div className="mt-4 p-4 rounded-2xl bg-[#FFF8F4] border border-[#FC4C02]/20 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <p className="text-[#686868]">Order ID</p>
                <p className="font-bold text-[#242424] font-mono-num">#{activeOrder.id}</p>
              </div>
              <div>
                <p className="text-[#686868]">Campus</p>
                <p className="font-bold text-[#242424]">
                  {activeOrder.campusName ||
                    ecosystem.campuses.find((c) => c.id === activeOrder.campusId)?.collegeName ||
                    activeOrder.campusId}
                </p>
              </div>
              <div>
                <p className="text-[#686868]">Selected Delivery Slot</p>
                <p className="font-bold text-[#FC4C02]">
                  {activeOrder.deliverySlotLabel || 'Scheduled Slot'}
                </p>
              </div>
              <div>
                <p className="text-[#686868]">Batch ID</p>
                <p className="font-bold text-[#242424] font-mono-num">
                  {activeOrder.batchId || 'Assigned'}
                </p>
              </div>
              <div>
                <p className="text-[#686868]">Batch Order Count</p>
                <p className="font-bold text-[#16A36A] tabular-nums">
                  {activeOrder.batchOrderCount ?? 1} / {activeOrder.batchMaxCapacity ?? 10} orders
                </p>
              </div>
              <div>
                <p className="text-[#686868]">Estimated Delivery Window</p>
                <p className="font-bold text-[#242424]">
                  {activeOrder.estimatedDeliveryWindow || activeOrder.deliverySlotLabel || 'Next Slot'}
                </p>
              </div>
            </div>
          )}

          {/* 4-Step Live Status Stepper */}
          {!isCancelled && (
            <div className="mt-5 p-4 rounded-2xl bg-[#FFF8F4] grid grid-cols-4 gap-2">
              {steps.map((st, idx) => {
                const done = currentStepIdx >= idx;
                return (
                  <div key={st} className="text-center">
                    <div
                      className={`h-1.5 rounded-full mb-2 ${
                        done ? 'bg-[#16A36A]' : 'bg-black/10'
                      }`}
                    />
                    <p className={`text-[10px] font-bold ${done ? 'text-[#242424]' : 'text-[#686868]'}`}>
                      {st.replace(/_/g, ' ')}
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-6 border-t border-black/8 pt-4 space-y-2.5">
            {activeOrder.items.map((item, idx) => {
              const existingRev = (ecosystem.reviews || []).find(
                (r) =>
                  r.orderId === activeOrder.id &&
                  r.menuItemId === item.menuItemId &&
                  r.userId === currentUser.id
              );
              return (
                <div key={idx} className="flex flex-wrap items-center justify-between gap-2 text-sm tabular-nums">
                  <div>
                    <span>
                      {item.quantity} × {item.name}
                    </span>
                    {item.selectedAddons && item.selectedAddons.length > 0 && (
                      <p className="text-[11px] text-[#686868]">{item.selectedAddons.join(', ')}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    {activeOrder.status === 'DELIVERED' && activeOrder.userId === currentUser.id && (
                      <button
                        type="button"
                        onClick={() =>
                          openReviewModal(
                            activeOrder.id,
                            item.menuItemId,
                            item.name,
                            activeOrder.restaurantName
                          )
                        }
                        className="px-2.5 py-1 rounded-lg bg-[#FFF0E8] text-[#FC4C02] text-xs font-bold hover:bg-[#FC4C02] hover:text-white transition-colors cursor-pointer"
                      >
                        {existingRev ? `Reviewed ★ ${existingRev.rating} (Edit)` : '★ Rate Dish'}
                      </button>
                    )}
                    <span className="font-semibold">₹{item.price * item.quantity}</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 pt-4 border-t border-black/8 space-y-1.5 text-sm tabular-nums">
            <div className="flex justify-between text-[#686868]">
              <span>Item Subtotal</span>
              <span>₹{activeOrder.subtotal}</span>
            </div>
            <div className="flex justify-between text-[#16A36A]">
              <span>Discount {activeOrder.couponCode ? `(${activeOrder.couponCode})` : ''}</span>
              <span>−₹{activeOrder.discount}</span>
            </div>
            {(activeOrder.regularDeliveryFee !== undefined || activeOrder.deliveryFee !== undefined) && (
              <>
                <div className="flex justify-between text-[#686868]">
                  <span>Base Delivery Charge</span>
                  <span className={(activeOrder.deliverySavings ?? 0) > 0 ? 'line-through' : ''}>
                    ₹{activeOrder.regularDeliveryFee ?? activeOrder.deliveryFee ?? 40}
                  </span>
                </div>
                <div className="flex justify-between text-[#242424] font-semibold">
                  <span>
                    {(activeOrder.deliverySplitCount ?? 1) > 1
                      ? `Split Delivery Charge (÷ ${activeOrder.deliverySplitCount} students)`
                      : 'Delivery Charge'}
                  </span>
                  <span>₹{activeOrder.deliveryFee ?? activeOrder.regularDeliveryFee ?? 40}</span>
                </div>
                {(activeOrder.deliverySavings ?? 0) > 0 && (
                  <div className="flex justify-between text-[#16A36A] font-bold">
                    <span>Slot Split Savings</span>
                    <span>₹{activeOrder.deliverySavings}</span>
                  </div>
                )}
              </>
            )}
            <div className="flex justify-between font-extrabold text-base text-[#242424] pt-2">
              <span>Final Payable (Demo)</span>
              <span>₹{activeOrder.totalAmount}</span>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              onClick={() => handleReorder(activeOrder.id)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FC4C02] text-white text-xs font-bold cursor-pointer"
            >
              <RotateCcw size={14} /> Reorder Meal
            </button>
            <button
              onClick={() => navigate('/budget')}
              className="px-4 py-2.5 rounded-xl bg-[#FFF0E8] text-[#FC4C02] text-xs font-bold cursor-pointer"
            >
              See Budget Impact →
            </button>
            {canCancel && (
              <button
                type="button"
                disabled={cancellingOrderId === activeOrder.id}
                onClick={() => void handleCancelOrder(activeOrder.id)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                <XCircle size={14} />{' '}
                {cancellingOrderId === activeOrder.id ? 'Cancelling...' : 'Cancel Order'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      {renderReviewModal()}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#242424] flex items-center gap-2.5">
            <Receipt size={26} className="text-[#FC4C02]" /> My Orders
          </h1>
          <p className="text-sm text-[#686868] mt-1">
            Order History · Connected directly to your Smart Student Budget tracker ({myOrders.length} orders)
          </p>
        </div>
        <button
          onClick={() => navigate('/discover')}
          className="px-4 py-2.5 rounded-xl bg-[#FC4C02] hover:bg-[#E9440A] text-white text-xs font-bold cursor-pointer"
        >
          Order Food
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'ALL' as const, label: `All Orders (${myOrders.length})` },
            { id: 'ACTIVE' as const, label: `Active Orders (${activeCount})` },
            { id: 'DELIVERED' as const, label: `Delivered Orders (${deliveredCount})` },
            { id: 'CANCELLED' as const, label: `Cancelled Orders (${cancelledCount})` },
          ]
        ).map((t) => (
          <button
            key={t.id}
            onClick={() => setFilterTab(t.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
              filterTab === t.id
                ? 'bg-[#242424] text-white'
                : 'bg-white text-[#686868] border border-black/8 hover:border-[#FC4C02]/40'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {filteredOrders.length === 0 ? (
        <div className="bg-white rounded-[24px] p-10 text-center border border-black/5 shadow-sm space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#FFF0E8] text-[#FC4C02] flex items-center justify-center mx-auto">
            <Receipt size={22} />
          </div>
          <p className="font-bold text-base text-[#242424]">
            {filterTab === 'ALL'
              ? `No orders yet for ${currentUser.name}`
              : `No ${filterTab.toLowerCase()} orders found`}
          </p>
          <p className="text-sm text-[#686868] max-w-md mx-auto">
            {filterTab === 'ALL'
              ? 'Explore affordable campus meals or join a Campus Crave Food Drop to see your orders here.'
              : 'Switch tabs or place a new campus order to track live status and delivery slots.'}
          </p>
          <div className="pt-1 flex justify-center gap-2.5">
            {filterTab !== 'ALL' && (
              <button
                onClick={() => setFilterTab('ALL')}
                className="px-4 py-2 rounded-xl bg-black/5 text-xs font-bold text-[#242424] cursor-pointer"
              >
                Show All Orders
              </button>
            )}
            <button
              onClick={() => navigate('/discover')}
              className="px-4 py-2 rounded-xl bg-[#FC4C02] text-white text-xs font-bold cursor-pointer"
            >
              Explore Food
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((ord) => {
            const canCancelRow =
              ord.status !== 'DELIVERED' && ord.status !== 'CANCELLED';
            return (
              <div
                key={ord.id}
                className="bg-white rounded-[22px] p-5 border border-black/8 shadow-sm space-y-3.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div onClick={() => navigate(`/orders/${ord.id}`)} className="cursor-pointer min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono-num font-bold text-[#242424]">#{ord.id}</span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          ord.status === 'CANCELLED'
                            ? 'bg-red-50 text-red-600'
                            : ord.status === 'DELIVERED'
                              ? 'bg-[#ECFDF5] text-[#16A36A]'
                              : 'bg-[#FFF0E8] text-[#FC4C02]'
                        }`}
                      >
                        {ord.status.replace(/_/g, ' ')}
                      </span>
                      <span className="text-[#686868]">
                        {new Date(ord.createdAt).toLocaleString('en-IN', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </span>
                    </div>
                    <h3 className="font-bold text-base text-[#242424] mt-1.5 hover:text-[#FC4C02] transition-colors">
                      {ord.restaurantName}
                    </h3>
                    <p className="text-xs text-[#686868] mt-1">
                      {ord.items.map((i) => `${i.quantity} × ${i.name}`).join(', ')}
                    </p>
                  </div>

                  <div className="text-right tabular-nums shrink-0">
                    <p className="text-xs text-[#686868]">Total Paid</p>
                    <p className="font-extrabold text-lg text-[#242424]">₹{ord.totalAmount}</p>
                  </div>
                </div>

                {/* Subtotal, Delivery Fee, Slot & Batch Details */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-2xl bg-[#FFF8F4] text-xs tabular-nums">
                  <div>
                    <p className="text-[#686868]">Item Subtotal</p>
                    <p className="font-bold text-[#242424]">₹{ord.subtotal}</p>
                  </div>
                  <div>
                    <p className="text-[#686868]">Delivery Fee</p>
                    <p className="font-bold text-[#242424]">
                      ₹{ord.deliveryFee ?? 0}
                      {(ord.deliverySplitCount ?? 1) > 1 && (
                        <span className="text-[#FC4C02] ml-1">(÷{ord.deliverySplitCount})</span>
                      )}
                      {ord.deliverySavings ? (
                        <span className="text-[#16A36A] ml-1">(Saved ₹{ord.deliverySavings})</span>
                      ) : null}
                    </p>
                  </div>
                  {ord.deliverySlotLabel && (
                    <div>
                      <p className="text-[#686868]">Delivery Slot</p>
                      <p className="font-bold text-[#FC4C02]">{ord.deliverySlotLabel}</p>
                    </div>
                  )}
                  {ord.batchId && (
                    <div>
                      <p className="text-[#686868]">Campus Crave Batch</p>
                      <p className="font-bold text-[#242424] font-mono-num">
                        {ord.batchId} · {ord.batchOrderCount ?? 1}/{ord.batchMaxCapacity ?? 10}
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    onClick={() => navigate(`/orders/${ord.id}`)}
                    className="text-xs font-bold text-[#FC4C02] hover:underline cursor-pointer"
                  >
                    View Order Details →
                  </button>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {ord.status === 'DELIVERED' && ord.items[0] && (
                      <button
                        onClick={() =>
                          openReviewModal(
                            ord.id,
                            ord.items[0].menuItemId,
                            ord.items[0].name,
                            ord.restaurantName
                          )
                        }
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#ECFDF5] text-[#16A36A] text-xs font-bold cursor-pointer"
                      >
                        <MessageSquare size={13} /> Rate Food
                      </button>
                    )}
                    {canCancelRow && (
                      <button
                        type="button"
                        disabled={cancellingOrderId === ord.id}
                        onClick={() => void handleCancelOrder(ord.id)}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 text-xs font-bold cursor-pointer disabled:opacity-60"
                      >
                        <XCircle size={13} />{' '}
                        {cancellingOrderId === ord.id ? 'Cancelling...' : 'Cancel Order'}
                      </button>
                    )}
                    <button
                      onClick={() => handleReorder(ord.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFF0E8] hover:bg-[#FC4C02] text-[#FC4C02] hover:text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      <RotateCcw size={13} /> Reorder
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
