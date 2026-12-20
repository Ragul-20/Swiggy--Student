import React, { useEffect, useState } from 'react';
import { Bot, CalendarDays, ExternalLink, Loader2, Plug, Plus, RotateCcw, Send, ShoppingBag, Sparkles, Star } from 'lucide-react';
import { DishVisual } from '../components/DishVisual.tsx';
import { useApp } from '../context/AppContext.tsx';
import { buildApiUrl } from '../lib/api.ts';
import type { MenuItem } from '../types/swiggy.ts';

interface McpStatusInfo {
  food: { endpoint: string; configured: boolean };
  dineout: { endpoint: string; configured: boolean };
  authType: string;
  docsUrl: string;
}

interface MealPlanSlot {
  day: string;
  meals: { slot: string; itemId: string; name: string; restaurantName: string; price: number }[];
  dayTotal: number;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  items?: MenuItem[];
  mealPlan?: MealPlanSlot[];
  modeLabel?: string;
}

const SUGGESTED_PROMPTS = [
  'Find vegetarian meals under ₹120.',
  'I have ₹500 for food this week.',
  'Suggest a healthy lunch.',
  'Find the cheapest biryani near my campus.',
  'Plan my meals for the next seven days.',
  'Best late-night study snacks under ₹75.',
];

const CHAT_STORAGE_KEY = 'swiggy_student_ai_chat_v1';

export const AiAssistantPage: React.FC = () => {
  const { ecosystem, selectedCampusId, currentUser, addToCart, navigate } = useApp();

  const mySpent = ecosystem.orders
    .filter((o) => o.userId === currentUser.id && o.status !== 'CANCELLED')
    .reduce((sum, o) => sum + o.totalAmount, 0);
  const weeklyRemaining = Math.max(100, (currentUser.weeklyBudget || 700) - mySpent);

  const [vegFilter, setVegFilter] = useState<'ALL' | 'VEG'>(
    currentUser.dietaryPreference === 'VEG' ? 'VEG' : 'ALL'
  );

  const defaultWelcome: ChatMessage = {
    id: 'welcome',
    sender: 'assistant',
    text: `Hi ${currentUser.name.split(' ')[0]}! I am your Swiggy Student Food Buddy. Every dish and meal plan I suggest comes directly from verified campus restaurant menus and live ₹ prices. Your remaining weekly budget is ₹${weeklyRemaining}.`,
    modeLabel: 'Menu-Grounded AI',
  };

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = sessionStorage.getItem(CHAT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as ChatMessage[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Ignore
    }
    return [defaultWelcome];
  });
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [mcpStatus, setMcpStatus] = useState<McpStatusInfo | null>(null);
  const [mcpResponse, setMcpResponse] = useState<string | null>(null);
  const [mcpLoading, setMcpLoading] = useState(false);

  useEffect(() => {
    fetch(buildApiUrl('/api/mcp/status'), { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: McpStatusInfo | null) => setMcpStatus(d))
      .catch(() => {});
  }, []);

  const inspectMcpTools = async (vertical: 'food' | 'dineout') => {
    setMcpLoading(true);
    setMcpResponse(null);
    try {
      const res = await fetch(buildApiUrl('/api/mcp/call'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vertical, action: 'list' }),
      });
      const data = (await res.json()) as { ok?: boolean; data?: unknown; error?: string };
      if (data.ok) {
        setMcpResponse(`Live Swiggy ${vertical.toUpperCase()} MCP tools: ${JSON.stringify(data.data).slice(0, 300)}`);
      } else {
        setMcpResponse(data.error || `Swiggy ${vertical} MCP unavailable.`);
      }
    } catch {
      setMcpResponse('Unable to reach server /api/mcp/call endpoint.');
    } finally {
      setMcpLoading(false);
    }
  };

  useEffect(() => {
    try {
      sessionStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-16)));
    } catch {
      // Ignore
    }
  }, [messages]);

  const isSwiggyStudentRelated = (trimmed: string) => {
    const lower = trimmed.toLowerCase();
    const domainRegex =
      /\b(swiggy|food|foods|meal|meals|eat|eating|hungry|crave|craving|cravings|drop|drops|menu|dish|dishes|restaurant|restaurants|retaurent|retaurents|restuarent|restuarents|restaurent|restaurents|restraunt|restraunts|resturant|resturants|kitchen|kitchens|canteen|mess|tiffin|breakfast|lunch|dinner|snack|snacks|biryani|biriyani|dosa|idli|momo|momos|parotta|thali|noodles|rice|burger|sandwich|pizza|coffee|tea|chai|juice|paneer|chicken|egg|veg|vegetarian|non-veg|healthy|protein|calories|combo|budget|affordable|cheap|cheapest|order|orders|delivery|pickup|slot|batch|coupon|discount|offer|student pass|reward|points|cart|meal plan|7 days|seven days|week|weekly|late-night|late night|midnight|campus crave|food drop|food buddy)\b/;
    if (domainRegex.test(lower) || /₹|\brs\.?\s*\d+|\bunder\s+\d+\b/.test(lower)) {
      return true;
    }
    return ecosystem.menuItems.some((m) =>
      m.name
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .some((tok) => tok.length >= 3 && lower.includes(tok))
    );
  };

  const isGreeting = (trimmed: string) => {
    const cleaned = trimmed
      .toLowerCase()
      .replace(/[!?.~,]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return /^(hi+|hello+|hey+|helo+|hola|namaste|good\s+(morning|afternoon|evening)|how\s+are\s+you|whats\s*up|what\s+is\s+up|sup|thanks|thank\s+you|ok|okay|bye)$/.test(
      cleaned
    );
  };

  const buildLocalFallback = (trimmed: string): ChatMessage => {
    if (isGreeting(trimmed)) {
      return {
        id: `local-${Date.now()}`,
        sender: 'assistant',
        text: 'Hi! I am Swiggy Student AI. How can I help you today? Ask me about campus menus, meals under ₹120, Campus Crave deals, or weekly meal plans.',
        items: [],
        modeLabel: 'Swiggy Student AI',
      };
    }
    if (!isSwiggyStudentRelated(trimmed)) {
      return {
        id: `local-${Date.now()}`,
        sender: 'assistant',
        text: 'Ask questions related to swiggy student',
        items: [],
        modeLabel: 'Swiggy Student Guard',
      };
    }
    const lower = trimmed.toLowerCase();
    const available = ecosystem.menuItems.filter((m) => m.isAvailable);
    const campusRests = ecosystem.restaurants.filter(
      (r) => r.approved && (r.campusId === selectedCampusId || r.servedCampusIds.includes(selectedCampusId))
    );
    if (
      /\b(restaurants?|retaurents?|restuarents?|restaurents?|restraunts?|resturants?|kitchens?|canteens?)\b/i.test(lower) &&
      !/\b(price|cost|how much|biryani|dosa|idli|momo|parotta|thali)\b/i.test(lower) &&
      campusRests.length > 0
    ) {
      return {
        id: `local-${Date.now()}`,
        sender: 'assistant',
        text: `${campusRests.length} verified campus restaurants are available right now: ${campusRests
          .map((r) => `${r.name} (${r.rating}★ · ₹${r.priceForTwo} for two)`)
          .join(' · ')}.`,
        items: campusRests
          .map((r) => available.find((m) => m.restaurantId === r.id))
          .filter((m): m is MenuItem => Boolean(m))
          .slice(0, 5),
        modeLabel: 'Local Menu Engine',
      };
    }
    const stopWords = new Set(['what', 'is', 'the', 'price', 'of', 'cost', 'how', 'much', 'available', 'avaliable', 'for', 'me', 'a', 'an', 'in', 'near']);
    const qTokens = lower.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((t) => t.length >= 2 && !stopWords.has(t));
    const phrase = qTokens.join(' ');
    const exactMatch = phrase ? available.find((m) => m.name.toLowerCase() === phrase) : undefined;
    if (exactMatch) {
      return {
        id: `local-${Date.now()}`,
        sender: 'assistant',
        text: `${exactMatch.name} costs ₹${exactMatch.price} at ${exactMatch.restaurantName}.`,
        items: [exactMatch],
        modeLabel: 'Local Menu Engine',
      };
    }
    const rupeeMatch = lower.match(/(?:₹|rs\.?|inr|under|budget|have|with)\s*(\d+)/);
    const budget = rupeeMatch ? Number(rupeeMatch[1]) : weeklyRemaining;
    const isVeg = vegFilter === 'VEG' || /\bveg\b|\bvegetarian\b/.test(lower);
    let pool = available.filter((m) => !isVeg || m.isVeg);
    if (/\bbiryani\b/.test(lower)) {
      pool = pool.filter((m) => m.category === 'Biryani');
    } else if (rupeeMatch && budget < 350) {
      const under = pool.filter((m) => m.price <= budget);
      if (under.length > 0) pool = under;
    }
    const sorted = [...pool].sort((a, b) => a.price - b.price || b.rating - a.rating).slice(0, 4);
    return {
      id: `local-${Date.now()}`,
      sender: 'assistant',
      text: `Showing ${sorted.length} verified campus dishes from our catalog${isVeg ? ' (Veg)' : ''} matched to ₹${budget}.`,
      items: sorted,
      modeLabel: 'Local Menu Engine',
    };
  };

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch(buildApiUrl('/api/ai/chat'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          campusId: selectedCampusId,
          dietaryPreference: vegFilter === 'VEG' ? 'VEG' : currentUser.dietaryPreference,
          weeklyRemainingBudget: weeklyRemaining,
        }),
      });
      if (!res.ok) throw new Error('AI route unavailable');
      const data = (await res.json()) as {
        reply?: string;
        itemIds?: string[];
        mealPlan?: MealPlanSlot[];
        mode?: string;
        error?: string;
      };

      const matchedItems = (data.itemIds || [])
        .map((id) => ecosystem.menuItems.find((m) => m.id === id))
        .filter((m): m is MenuItem => Boolean(m));

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          sender: 'assistant',
          text: data.reply || data.error || 'Here are verified menu matches for your request.',
          items: matchedItems,
          mealPlan: data.mealPlan,
          modeLabel:
            data.mode === 'GEMINI_AI'
              ? 'Gemini AI · Verified Menu Grounded'
              : 'Smart Menu Engine · Verified Catalog',
        },
      ]);
    } catch {
      setMessages((prev) => [...prev, buildLocalFallback(trimmed)]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get('q');
    if (q) {
      void sendPrompt(q);
      window.history.replaceState({}, '', '/ai-assistant');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addDayPlanToCart = (dayPlan: MealPlanSlot) => {
    dayPlan.meals.forEach((meal) => {
      const item = ecosystem.menuItems.find((m) => m.id === meal.itemId);
      if (item) addToCart(item, 1);
    });
  };

  return (
    <div className="max-w-[1040px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#FC4C02]">
            <Bot size={15} /> AI Food Assistant
          </div>
          <h1 className="font-display text-3xl font-extrabold text-[#242424] mt-1">
            Your personal food buddy
          </h1>
          <p className="text-sm text-[#686868] mt-1">
            Personalized campus recommendations &amp; 7-day meal planning grounded in live ₹ prices.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex bg-white p-1 rounded-xl border border-black/8 text-xs font-bold">
            <button
              type="button"
              onClick={() => setVegFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer ${vegFilter === 'ALL' ? 'bg-[#242424] text-white' : 'text-[#686868]'
                }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setVegFilter('VEG')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer ${vegFilter === 'VEG' ? 'bg-[#16A36A] text-white' : 'text-[#686868]'
                }`}
            >
              Pure Veg
            </button>
          </div>
          <div className="bg-white px-4 py-2 rounded-xl border border-black/8 text-xs tabular-nums">
            Weekly Left: <span className="font-extrabold text-[#16A36A]">₹{weeklyRemaining}</span>
          </div>
          <button
            type="button"
            onClick={() => setMessages([defaultWelcome])}
            className="p-2 rounded-xl bg-white border border-black/8 text-[#686868] hover:text-[#242424] cursor-pointer"
            title="Reset conversation"
          >
            <RotateCcw size={15} />
          </button>
        </div>
      </div>

      {/* Suggested Prompts */}
      <div className="flex flex-wrap gap-2">
        {SUGGESTED_PROMPTS.map((p) => (
          <button
            key={p}
            onClick={() => void sendPrompt(p)}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl bg-white hover:bg-[#FFF0E8] border border-black/8 text-xs font-semibold text-[#242424] transition-colors cursor-pointer"
          >
            {p}
          </button>
        ))}
      </div>

      {/* Chat Stream */}
      <div className="bg-white rounded-[26px] border border-black/8 shadow-sm overflow-hidden flex flex-col min-h-[500px] max-h-[68vh]">
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-[20px] px-4 py-3 text-sm leading-relaxed ${msg.sender === 'user'
                    ? 'bg-[#FC4C02] text-white'
                    : 'bg-[#FFF8F4] text-[#242424] border border-black/5'
                  }`}
              >
                {msg.modeLabel && (
                  <p className="text-[11px] font-bold text-[#FC4C02] mb-1 flex items-center gap-1">
                    <Sparkles size={12} /> {msg.modeLabel}
                  </p>
                )}
                <p>{msg.text}</p>
              </div>

              {/* 7-Day Meal Plan Grid if returned */}
              {msg.mealPlan && msg.mealPlan.length > 0 && (
                <div className="mt-3 w-full space-y-2">
                  <p className="text-xs font-bold text-[#242424] flex items-center gap-1.5">
                    <CalendarDays size={14} className="text-[#FC4C02]" /> Budget Meal Plan Breakdown
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {msg.mealPlan.map((day) => (
                      <div
                        key={day.day}
                        className="rounded-2xl border border-black/10 bg-[#FFF8F4] p-3.5 space-y-2 flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between text-xs font-extrabold">
                            <span className="text-[#FC4C02]">{day.day}</span>
                            <span className="tabular-nums text-[#16A36A]">₹{day.dayTotal}</span>
                          </div>
                          <div className="mt-2 space-y-1.5">
                            {day.meals.map((m, idx) => (
                              <div
                                key={idx}
                                onClick={() => navigate(`/food/${m.itemId}`)}
                                className="flex items-center justify-between text-xs bg-white px-2.5 py-1.5 rounded-lg cursor-pointer hover:bg-[#FFF0E8]"
                              >
                                <span className="truncate pr-2">
                                  <strong className="text-[#686868]">{m.slot}:</strong> {m.name}
                                </span>
                                <span className="font-bold tabular-nums shrink-0">₹{m.price}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => addDayPlanToCart(day)}
                          className="w-full py-1.5 rounded-lg bg-white hover:bg-[#FC4C02] text-[#FC4C02] hover:text-white border border-[#FC4C02]/20 text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                        >
                          <ShoppingBag size={12} /> Add {day.day} to Cart
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {msg.items && msg.items.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3 w-full max-w-2xl">
                  {msg.items.map((item) => (
                    <div
                      key={item.id}
                      className="bg-white rounded-2xl p-3 border border-black/10 shadow-xs flex items-center gap-3 justify-between"
                    >
                      <div
                        onClick={() => navigate(`/food/${item.id}`)}
                        className="flex items-center gap-3 min-w-0 cursor-pointer"
                      >
                        <DishVisual item={item} className="w-16 h-16 rounded-xl shrink-0" />
                        <div className="min-w-0">
                          <p className="font-bold text-sm text-[#242424] truncate">{item.name}</p>
                          <p className="text-xs text-[#686868] truncate">{item.restaurantName}</p>
                          <div className="flex items-center gap-2 text-xs mt-1 tabular-nums">
                            <span className="font-extrabold text-[#FC4C02]">₹{item.price}</span>
                            <span className="text-[#16A36A] flex items-center gap-0.5 font-semibold">
                              <Star size={11} className="fill-[#16A36A]" /> {item.rating}
                            </span>
                          </div>
                        </div>
                      </div>
                      <button
                        onClick={() => addToCart(item)}
                        className="p-2 rounded-xl bg-[#FFF0E8] hover:bg-[#FC4C02] text-[#FC4C02] hover:text-white transition-colors shrink-0 cursor-pointer"
                        aria-label={`Add ${item.name} to cart`}
                      >
                        <Plus size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-xs font-semibold text-[#686868]">
              <Loader2 size={15} className="animate-spin text-[#FC4C02]" />
              Checking verified campus menus &amp; your budget...
            </div>
          )}
        </div>

        {/* Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendPrompt(input);
          }}
          className="p-4 border-t border-black/8 bg-[#FFF8F4] flex items-center gap-2.5"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask e.g. 'Plan 7 days of veg meals under ₹600'"
            className="flex-1 bg-white px-4 py-3 rounded-xl border border-black/10 text-sm focus:outline-none focus:border-[#FC4C02]"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="px-5 py-3 rounded-xl bg-[#FC4C02] hover:bg-[#E9440A] text-white text-sm font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <Send size={15} /> Send
          </button>
        </form>
      </div>

      {/* Official Swiggy MCP (Food & Dineout) Connector */}
      <div className="bg-white rounded-[24px] p-5 sm:p-6 border border-black/8 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#FC4C02] flex items-center gap-1.5">
              <Plug size={14} /> Official Swiggy MCP Integration (Food &amp; Dineout)
            </p>
            <p className="text-xs text-[#686868] mt-1">
              Connects to <code>mcp.swiggy.com/food</code> and <code>mcp.swiggy.com/dineout</code> via OAuth 2.1 PKCE when server credentials are configured. Never simulates live Swiggy MCP data.
            </p>
          </div>
          <a
            href={mcpStatus?.docsUrl || 'https://mcp.swiggy.com/builders/docs/index.md'}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs font-bold text-[#FC4C02] hover:underline shrink-0"
          >
            Swiggy MCP Docs <ExternalLink size={12} />
          </a>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <button
            type="button"
            disabled={mcpLoading}
            onClick={() => void inspectMcpTools('food')}
            className="px-3.5 py-2 rounded-xl bg-[#FFF8F4] hover:bg-[#FFF0E8] border border-black/8 font-bold cursor-pointer"
          >
            Test Swiggy Food MCP ({mcpStatus?.food.configured ? 'Token Active' : 'OAuth Required'})
          </button>
          <button
            type="button"
            disabled={mcpLoading}
            onClick={() => void inspectMcpTools('dineout')}
            className="px-3.5 py-2 rounded-xl bg-[#FFF8F4] hover:bg-[#FFF0E8] border border-black/8 font-bold cursor-pointer"
          >
            Test Swiggy Dineout MCP ({mcpStatus?.dineout.configured ? 'Token Active' : 'OAuth Required'})
          </button>
        </div>

        {mcpResponse && (
          <div className="p-3.5 rounded-xl bg-[#FFF8F4] border border-black/8 text-xs text-[#242424]">
            {mcpResponse}
          </div>
        )}
      </div>
    </div>
  );
};
