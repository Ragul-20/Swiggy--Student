import React, { useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Database,
  ExternalLink,
  HelpCircle,
  MapPin,
  Settings,
  ShieldCheck,
  Sparkles,
  Store,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { buildApiUrl } from '../lib/api.ts';
import type { SupportTicket } from '../types/swiggy.ts';

interface McpStatusPayload {
  food: { endpoint: string; configured: boolean };
  dineout: { endpoint: string; configured: boolean };
  authType: string;
  docsUrl: string;
  oauthDiscoveryUrl: string;
  clientConfigured: boolean;
}

export const CampusSelectionPage: React.FC = () => {
  const { ecosystem, selectedCampusId, setSelectedCampusId, navigate } = useApp();

  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-[#FC4C02]">Campus Hubs</p>
        <h1 className="font-display text-3xl font-extrabold text-[#242424] mt-1">
          Select Your College Campus
        </h1>
        <p className="text-sm text-[#686868] mt-1">
          All restaurants, Campus Crave demand pools, community polls, and pickup hubs scope automatically to your active campus.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {ecosystem.campuses.map((campus) => {
          const isSelected = campus.id === selectedCampusId;
          const restCount = ecosystem.restaurants.filter(
            (r) => r.approved && (r.servedCampusIds.includes(campus.id) || r.campusId === campus.id)
          ).length;
          const dropCount = ecosystem.foodDrops.filter((d) => d.campusId === campus.id).length;
          const cravingCount = ecosystem.cravings.filter((c) => c.campusId === campus.id).length;

          return (
            <div
              key={campus.id}
              className={`bg-white rounded-[24px] p-6 border shadow-sm flex flex-col justify-between space-y-5 ${
                isSelected ? 'border-[#FC4C02] ring-2 ring-[#FC4C02]/15' : 'border-black/8'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#FC4C02]">
                    <MapPin size={14} /> {campus.city}
                  </span>
                  {isSelected && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#FFF0E8] text-[#FC4C02] text-[11px] font-bold">
                      Active Campus
                    </span>
                  )}
                </div>
                <h2 className="font-display text-xl font-extrabold text-[#242424] mt-2">
                  {campus.collegeName}
                </h2>
                <p className="text-xs text-[#686868] mt-0.5">{campus.campusName}</p>

                <div className="grid grid-cols-3 gap-2 mt-4 text-center tabular-nums">
                  <div className="p-2.5 rounded-xl bg-[#FFF8F4]">
                    <p className="text-[10px] text-[#686868]">Students</p>
                    <p className="font-extrabold text-sm">{campus.activeStudents}</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#FFF8F4]">
                    <p className="text-[10px] text-[#686868]">Kitchens</p>
                    <p className="font-extrabold text-sm">{restCount}</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#FFF8F4]">
                    <p className="text-[10px] text-[#686868]">Crave Live</p>
                    <p className="font-extrabold text-sm text-[#FC4C02]">{dropCount + cravingCount}</p>
                  </div>
                </div>

                <div className="mt-4 space-y-1 text-xs text-[#686868]">
                  <p>
                    <strong className="text-[#242424]">Pickup Hubs:</strong> {campus.pickupHubs.join(', ')}
                  </p>
                  <p>
                    <strong className="text-[#242424]">Hostels:</strong> {campus.hostels.join(', ')}
                  </p>
                </div>
              </div>

              <button
                onClick={() => {
                  setSelectedCampusId(campus.id);
                  navigate('/discover');
                }}
                className={`w-full py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-[#242424] text-white'
                    : 'bg-[#FC4C02] hover:bg-[#E9440A] text-white'
                }`}
              >
                {isSelected ? 'Explore Campus Food →' : `Switch to ${campus.collegeName}`}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const NotificationsPage: React.FC = () => {
  const { ecosystem, currentUser, selectedCampusId, markNotificationRead, markAllNotificationsRead, navigate } = useApp();
  const [filter, setFilter] = useState<'ALL' | 'UNREAD'>('ALL');

  const visible = ecosystem.notifications.filter(
    (n) =>
      (n.userId === 'ALL' || n.userId === currentUser.id) &&
      (n.campusId === selectedCampusId || n.campusId === 'ALL') &&
      (filter === 'ALL' || !n.read)
  );

  return (
    <div className="max-w-[880px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#FC4C02]">Campus Alerts</p>
          <h1 className="font-display text-3xl font-extrabold text-[#242424] mt-1">Notifications</h1>
          <p className="text-sm text-[#686868] mt-1">
            Live Campus Crave deal activations, order status updates, and Student Pass verification alerts.
          </p>
        </div>
        <button
          onClick={markAllNotificationsRead}
          className="px-4 py-2 rounded-xl bg-[#FFF0E8] text-[#FC4C02] text-xs font-bold cursor-pointer"
        >
          Mark All Read
        </button>
      </div>

      <div className="flex gap-2">
        {(['ALL', 'UNREAD'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setFilter(t)}
            className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              filter === t ? 'bg-[#242424] text-white' : 'bg-white text-[#686868] border border-black/8'
            }`}
          >
            {t === 'ALL' ? 'All Alerts' : 'Unread Only'}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="bg-white rounded-[24px] p-10 text-center border border-black/5">
          <Bell size={26} className="mx-auto text-[#FC4C02] mb-2" />
          <p className="font-bold text-sm">You&apos;re all caught up!</p>
          <p className="text-xs text-[#686868] mt-1">New Food Drops and order updates appear here in real time.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((n) => (
            <div
              key={n.id}
              onClick={() => markNotificationRead(n.id)}
              className={`bg-white rounded-[20px] p-5 border shadow-xs cursor-pointer transition-all flex items-start justify-between gap-4 ${
                n.read ? 'border-black/5 opacity-80' : 'border-[#FC4C02]/40 bg-[#FFF8F4]'
              }`}
            >
              <div>
                <div className="flex items-center gap-2">
                  {!n.read && <span className="w-2 h-2 rounded-full bg-[#FC4C02]" />}
                  <h3 className="font-bold text-sm text-[#242424]">{n.title}</h3>
                </div>
                <p className="text-xs text-[#686868] mt-1 leading-relaxed">{n.message}</p>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  navigate(n.title.toLowerCase().includes('order') ? '/orders' : '/campus-crave');
                }}
                className="text-xs font-bold text-[#FC4C02] hover:underline shrink-0 cursor-pointer"
              >
                Open →
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const SettingsPage: React.FC = () => {
  const { currentUser, backendMode, updateCurrentUserProfile, resetDemoData, navigate } = useApp();
  const [alertPct, setAlertPct] = useState(currentUser.budgetAlertThreshold || 80);
  const [notifEnabled, setNotifEnabled] = useState(currentUser.notificationsEnabled ?? true);
  const [mcpStatus, setMcpStatus] = useState<McpStatusPayload | null>(null);

  useEffect(() => {
    setAlertPct(currentUser.budgetAlertThreshold || 80);
    setNotifEnabled(currentUser.notificationsEnabled ?? true);
  }, [currentUser.id, currentUser.budgetAlertThreshold, currentUser.notificationsEnabled]);

  useEffect(() => {
    fetch(buildApiUrl('/api/mcp/status'), { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: McpStatusPayload | null) => setMcpStatus(d))
      .catch(() => {});
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateCurrentUserProfile({
      budgetAlertThreshold: Number(alertPct),
      notificationsEnabled: notifEnabled,
    });
  };

  return (
    <div className="max-w-[920px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-[#FC4C02]">Preferences &amp; Integrations</p>
        <h1 className="font-display text-3xl font-extrabold text-[#242424] mt-1 flex items-center gap-2">
          <Settings size={24} className="text-[#FC4C02]" /> Account Settings
        </h1>
      </div>

      <form onSubmit={handleSaveSettings} className="bg-white rounded-[24px] p-6 border border-black/8 shadow-sm space-y-5">
        <h2 className="font-display text-lg font-bold">Alerts &amp; Budget Thresholds</h2>
        <div>
          <label className="block text-xs font-bold text-[#242424] mb-1.5">
            Smart Budget Alert Threshold ({alertPct}%)
          </label>
          <input
            type="range"
            min={50}
            max={95}
            step={5}
            value={alertPct}
            onChange={(e) => setAlertPct(Number(e.target.value))}
            className="w-full accent-[#FC4C02]"
          />
        </div>
        <label className="flex items-center gap-2.5 text-sm font-semibold cursor-pointer">
          <input
            type="checkbox"
            checked={notifEnabled}
            onChange={(e) => setNotifEnabled(e.target.checked)}
            className="accent-[#FC4C02] w-4 h-4"
          />
          Enable Campus Crave Drop &amp; Order Realtime Alerts
        </label>
        <div className="flex flex-wrap gap-3">
          <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#FC4C02] text-white text-xs font-bold cursor-pointer">
            Save Settings
          </button>
          <button
            type="button"
            onClick={() => navigate('/onboarding')}
            className="px-5 py-2.5 rounded-xl bg-[#FFF0E8] text-[#FC4C02] text-xs font-bold cursor-pointer"
          >
            Edit Campus &amp; Dietary Profile
          </button>
        </div>
      </form>

      {/* Backend & Swiggy MCP Status */}
      <div className="bg-white rounded-[24px] p-6 border border-black/8 shadow-sm space-y-4">
        <h2 className="font-display text-lg font-bold flex items-center gap-2">
          <Database size={18} className="text-[#FC4C02]" /> Backend &amp; Swiggy MCP Status
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-2xl bg-[#FFF8F4] space-y-1">
            <p className="font-bold text-[#242424]">Database &amp; Realtime Mode</p>
            <p className="text-[#16A36A] font-extrabold">
              {backendMode === 'MONGODB_LIVE' ? 'MongoDB Atlas + Express SSE Realtime Connected' : 'Persistent Local Demo Mode'}
            </p>
            <p className="text-[#686868]">
              Configure <code>MONGODB_URI</code> &amp; <code>JWT_SECRET</code> in your backend environment to switch to MongoDB Atlas persistence.
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-[#FFF8F4] space-y-1">
            <p className="font-bold text-[#242424]">Official Swiggy MCP (Food &amp; Dineout)</p>
            <p className="font-semibold text-[#242424]">
              Food: {mcpStatus?.food.configured ? 'Connected (OAuth 2.1)' : 'Not Authenticated (OAuth 2.1 PKCE required)'}
            </p>
            <p className="font-semibold text-[#242424]">
              Dineout: {mcpStatus?.dineout.configured ? 'Connected (OAuth 2.1)' : 'Not Authenticated (OAuth 2.1 PKCE required)'}
            </p>
            <a
              href="https://mcp.swiggy.com/builders/docs/index.md"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[#FC4C02] font-bold hover:underline mt-1"
            >
              Swiggy Builders MCP Docs <ExternalLink size={11} />
            </a>
          </div>
        </div>
        <div className="pt-2 border-t border-black/8 flex items-center justify-between">
          <span className="text-xs text-[#686868]">Reset local demo state to initial seeded campus records</span>
          <button
            onClick={() => void resetDemoData()}
            className="px-4 py-2 rounded-xl bg-black/5 hover:bg-black/10 text-xs font-bold cursor-pointer"
          >
            Reset Demo Data
          </button>
        </div>
      </div>
    </div>
  );
};

export const SupportPage: React.FC = () => {
  const { ecosystem, currentUser, createSupportTicket, resolveSupportTicket } = useApp();
  const [category, setCategory] = useState<SupportTicket['category']>('ORDER_ISSUE');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [orderId, setOrderId] = useState('');

  const myTickets = (ecosystem.supportTickets || []).filter(
    (t) =>
      t.userId === currentUser.id ||
      currentUser.role === 'CAMPUS_ADMIN' ||
      currentUser.role === 'PLATFORM_ADMIN'
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) return;
    createSupportTicket({ category, subject, message, orderId });
    setSubject('');
    setMessage('');
    setOrderId('');
  };

  return (
    <div className="max-w-[1040px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-[#FC4C02]">Campus Help Desk</p>
        <h1 className="font-display text-3xl font-extrabold text-[#242424] mt-1 flex items-center gap-2">
          <HelpCircle size={25} className="text-[#FC4C02]" /> Support &amp; Disclosures
        </h1>
        <p className="text-sm text-[#686868] mt-1">
          Get help with Campus Crave thresholds, simulated escrow refunds, or Student Pass verification.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form onSubmit={handleSubmit} className="lg:col-span-6 bg-white rounded-[24px] p-6 border border-black/8 shadow-sm space-y-4">
          <h2 className="font-display text-lg font-bold">Submit a Support Ticket</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#686868] mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SupportTicket['category'])}
                className="w-full px-3 py-2.5 rounded-xl border border-black/15 text-xs font-semibold bg-white"
              >
                <option value="ORDER_ISSUE">Order Issue</option>
                <option value="CAMPUS_CRAVE_REFUND">Campus Crave Refund</option>
                <option value="STUDENT_VERIFICATION">Student ID Verification</option>
                <option value="PARTNER_ONBOARDING">Partner Onboarding</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#686868] mb-1">Order ID (Optional)</label>
              <input
                type="text"
                value={orderId}
                onChange={(e) => setOrderId(e.target.value)}
                placeholder="e.g. ord-1004"
                className="w-full px-3 py-2.5 rounded-xl border border-black/15 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-[#686868] mb-1">Subject</label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Briefly describe your issue"
              className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#686868] mb-1">Details</label>
            <textarea
              rows={3}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Include pickup hub, drop name, or campus details..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm"
            />
          </div>
          <button type="submit" className="w-full py-3 rounded-xl bg-[#FC4C02] text-white text-xs font-bold cursor-pointer">
            Submit Ticket
          </button>
        </form>

        <div className="lg:col-span-6 space-y-4">
          <div className="bg-white rounded-[24px] p-6 border border-black/8 shadow-sm space-y-3">
            <h2 className="font-display text-lg font-bold flex items-center gap-2">
              <ShieldCheck size={18} className="text-[#16A36A]" /> Hackathon &amp; Simulation Disclosures
            </h2>
            <ul className="text-xs text-[#686868] space-y-2 leading-relaxed">
              <li>• <strong>Simulated Payments:</strong> UPI, Student Wallet, and Campus Crave escrow holds are simulated—no real financial transactions occur.</li>
              <li>• <strong>Student Verification:</strong> College ID verification can be tested directly via the Campus Admin Verification Queue.</li>
              <li>• <strong>Swiggy MCP:</strong> Live Swiggy Food &amp; Dineout MCP calls run only when authentic OAuth 2.1 tokens are configured on the server.</li>
            </ul>
          </div>

          <div className="bg-white rounded-[24px] p-6 border border-black/8 shadow-sm space-y-3">
            <h2 className="font-display text-lg font-bold">Recent Tickets ({myTickets.length})</h2>
            {myTickets.length === 0 ? (
              <p className="text-xs text-[#686868]">No open tickets.</p>
            ) : (
              myTickets.map((t) => (
                <div key={t.id} className="p-3.5 rounded-2xl bg-[#FFF8F4] flex items-start justify-between gap-3 text-xs">
                  <div>
                    <p className="font-bold text-[#242424]">{t.subject}</p>
                    <p className="text-[#686868] mt-0.5">{t.message}</p>
                    <p className="text-[11px] text-[#686868] mt-1">
                      #{t.id} · {t.category.replace(/_/g, ' ')} · {t.userName}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <span className={`font-bold ${t.status === 'RESOLVED' ? 'text-[#16A36A]' : 'text-[#FC4C02]'}`}>
                      {t.status}
                    </span>
                    {(currentUser.role === 'CAMPUS_ADMIN' || currentUser.role === 'PLATFORM_ADMIN') && (
                      <button
                        onClick={() => resolveSupportTicket(t.id)}
                        className="text-[11px] font-bold underline cursor-pointer"
                      >
                        {t.status === 'OPEN' ? 'Mark Resolved' : 'Reopen'}
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const RestaurantOnboardingPage: React.FC = () => {
  const { ecosystem, selectedCampusId, registerRestaurantPartner, navigate } = useApp();
  const [name, setName] = useState('');
  const [campusId, setCampusId] = useState(selectedCampusId);
  const [servedCampusIds, setServedCampusIds] = useState<string[]>([selectedCampusId]);
  const [campusDropdownOpen, setCampusDropdownOpen] = useState(true);
  const [cuisines, setCuisines] = useState('South Indian, Biryani, Combos');

  const toggleServedCampus = (id: string) => {
    setServedCampusIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      }
      return [...prev, id];
    });
  };
  const [pickupEstimate, setPickupEstimate] = useState('10 mins pickup');
  const [priceForTwo, setPriceForTwo] = useState(160);
  const [isPureVeg, setIsPureVeg] = useState(false);
  const [tagline, setTagline] = useState('');
  const [studentOfferBadge, setStudentOfferBadge] = useState('15% OFF for Student Pass');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    registerRestaurantPartner({
      name,
      campusId,
      servedCampusIds,
      cuisines: cuisines.split(',').map((s) => s.trim()).filter(Boolean),
      isPureVeg,
      pickupEstimate,
      priceForTwo,
      tagline,
      studentOfferBadge,
    });
    navigate('/restaurant/dashboard');
  };

  return (
    <div className="max-w-[720px] mx-auto px-4 sm:px-6 py-10">
      <div className="bg-white rounded-[26px] p-7 sm:p-9 border border-black/8 shadow-sm">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#FC4C02]">
          <Store size={15} /> Restaurant Partner Onboarding
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#242424] mt-1">
          Register Your Campus Kitchen
        </h1>
        <p className="text-sm text-[#686868] mt-1.5">
          Launch student menus, view live campus cravings, and publish minimum-order Food Drops. New kitchens appear in Platform Admin&apos;s approval queue.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#242424] mb-1">Kitchen / Canteen Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Chettinad Hostel Express"
              className="w-full px-4 py-2.5 rounded-xl border border-black/15 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#242424] mb-1">Primary Campus</label>
              <select
                value={campusId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setCampusId(nextId);
                  setServedCampusIds((prev) => (prev.includes(nextId) ? prev : [nextId, ...prev]));
                }}
                className="w-full px-4 py-2.5 rounded-xl border border-black/15 text-sm bg-white"
              >
                {ecosystem.campuses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.collegeName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#242424] mb-1">Cuisines (comma separated)</label>
              <input
                type="text"
                value={cuisines}
                onChange={(e) => setCuisines(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-black/15 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-[#242424] mb-1">
              Add Campuses for Delivery (Checkboxes)
            </label>
            <div className="rounded-xl border border-black/15 bg-white overflow-hidden">
              <button
                type="button"
                onClick={() => setCampusDropdownOpen((v) => !v)}
                aria-expanded={campusDropdownOpen}
                className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-semibold text-[#242424] cursor-pointer hover:bg-[#FFF8F4]"
              >
                <span>
                  {servedCampusIds.length} campus{servedCampusIds.length > 1 ? 'es' : ''} selected (
                  {ecosystem.campuses
                    .filter((c) => servedCampusIds.includes(c.id))
                    .map((c) => c.collegeName)
                    .join(', ')}
                  )
                </span>
                <span>{campusDropdownOpen ? '▲' : '▼'}</span>
              </button>
              {campusDropdownOpen && (
                <div className="border-t border-black/10 px-4 py-2.5 grid grid-cols-1 sm:grid-cols-3 gap-2 bg-[#FFF8F4]/60">
                  {ecosystem.campuses.map((c) => (
                    <label key={c.id} className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={servedCampusIds.includes(c.id)}
                        onChange={() => toggleServedCampus(c.id)}
                        className="accent-[#FC4C02] w-4 h-4"
                      />
                      <span>{c.collegeName}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#242424] mb-1">Pickup Time</label>
              <input
                type="text"
                value={pickupEstimate}
                onChange={(e) => setPickupEstimate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#242424] mb-1">Price for Two (₹)</label>
              <input
                type="number"
                min={60}
                value={priceForTwo}
                onChange={(e) => setPriceForTwo(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm tabular-nums"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPureVeg}
                  onChange={(e) => setIsPureVeg(e.target.checked)}
                  className="accent-[#16A36A] w-4 h-4"
                />
                Pure Veg Kitchen
              </label>
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-[#242424] mb-1">Student Launch Offer Badge</label>
            <input
              type="text"
              value={studentOfferBadge}
              onChange={(e) => setStudentOfferBadge(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-black/15 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#242424] mb-1">Tagline</label>
            <input
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="Fast hostel portions under ₹99..."
              className="w-full px-4 py-2.5 rounded-xl border border-black/15 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full py-3.5 rounded-xl bg-[#FC4C02] hover:bg-[#E9440A] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Sparkles size={15} /> Submit &amp; Open Partner Portal
          </button>
        </form>
      </div>
    </div>
  );
};
