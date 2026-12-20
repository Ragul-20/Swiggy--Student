import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Calendar,
  Camera,
  Flag,
  Flame,
  Heart,
  MapPin,
  Megaphone,
  MessageCircle,
  Plus,
  ShoppingBag,
  Trash2,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { uploadDishImage } from '../lib/api.ts';
import type { CommunityPost } from '../types/swiggy.ts';

export const CommunityPage: React.FC = () => {
  const {
    ecosystem,
    selectedCampusId,
    selectedCampus,
    currentUser,
    createCommunityPost,
    joinGroupPost,
    likeCommunityPost,
    commentCommunityPost,
    reportCommunityPost,
    addGroupCartItem,
    checkoutGroupOrder,
    voteOnPoll,
    createCommunityPoll,
    deleteCommunityPost,
    navigate,
  } = useApp();

  const [showForm, setShowForm] = useState(false);
  const [postFilter, setPostFilter] = useState<'ALL' | CommunityPost['postType']>('ALL');
  const [postType, setPostType] = useState<CommunityPost['postType']>('HOSTEL_GROUP');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [eventTime, setEventTime] = useState('Tonight, 9:00 PM');
  const [eventLocation, setEventLocation] = useState(selectedCampus.pickupHubs[0] || 'Main Gate Hub');
  const [targetRestaurantId, setTargetRestaurantId] = useState('');
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [groupMenuSelect, setGroupMenuSelect] = useState<Record<string, string>>({});

  useEffect(() => {
    setEventLocation(selectedCampus.pickupHubs[0] || 'Main Gate Hub');
  }, [selectedCampusId, selectedCampus.pickupHubs]);

  // Poll Creation state
  const [showPollForm, setShowPollForm] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOpt1, setPollOpt1] = useState('');
  const [pollOpt2, setPollOpt2] = useState('');
  const [pollOpt3, setPollOpt3] = useState('');

  const campusPosts = ecosystem.communityPosts.filter(
    (p) => p.campusId === selectedCampusId && (postFilter === 'ALL' || p.postType === postFilter)
  );
  const campusPolls = ecosystem.communityPolls.filter((p) => p.campusId === selectedCampusId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    const rest = ecosystem.restaurants.find((r) => r.id === targetRestaurantId);
    createCommunityPost({
      postType,
      title: title.trim(),
      body: body.trim(),
      eventTime: postType === 'CAMPUS_EVENT' ? eventTime.trim() : undefined,
      eventLocation: postType === 'CAMPUS_EVENT' ? eventLocation.trim() : undefined,
      targetRestaurantId: rest?.id,
      targetRestaurantName: rest?.name,
      photoUrl: photoUrl || undefined,
    });
    setTitle('');
    setBody('');
    setPhotoUrl('');
    setTargetRestaurantId('');
    setShowForm(false);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await uploadDishImage(file);
    setPhotoUrl(url);
  };

  const handleCreatePoll = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pollQuestion.trim() || !pollOpt1.trim() || !pollOpt2.trim()) return;
    createCommunityPoll(pollQuestion, [pollOpt1, pollOpt2, pollOpt3]);
    setPollQuestion('');
    setPollOpt1('');
    setPollOpt2('');
    setPollOpt3('');
    setShowPollForm(false);
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#FC4C02]">
            Campus Food Community · {selectedCampus.collegeName}
          </p>
          <h1 className="font-display text-3xl font-extrabold text-[#242424] mt-1">
            Hostel Food Groups, Events &amp; Polls
          </h1>
          <p className="text-sm text-[#686868] mt-1">
            Coordinate group carts, mess-off meetups, birthday bundles, and live campus food polls.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 self-start">
          <button
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FC4C02] hover:bg-[#E9440A] text-white text-xs sm:text-sm font-bold cursor-pointer"
          >
            <Plus size={16} /> Start Group / Event
          </button>
          <button
            onClick={() => setShowPollForm((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-black/10 hover:border-[#FC4C02] text-[#242424] text-xs sm:text-sm font-bold cursor-pointer"
          >
            <BarChart3 size={16} className="text-[#FC4C02]" /> New Food Poll
          </button>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-[24px] p-6 border border-[#FC4C02]/30 shadow-sm space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#686868] mb-1">Topic Type</label>
              <select
                value={postType}
                onChange={(e) => setPostType(e.target.value as CommunityPost['postType'])}
                className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm bg-white"
              >
                <option value="HOSTEL_GROUP">Hostel Group Order</option>
                <option value="CAMPUS_EVENT">Campus Food Event</option>
                <option value="BIRTHDAY_BUNDLE">Birthday Food Bundle</option>
                <option value="FOOD_TIP">Budget Food Tip</option>
                {(currentUser.role === 'CAMPUS_ADMIN' || currentUser.role === 'PLATFORM_ADMIN') && (
                  <option value="ANNOUNCEMENT">Campus Announcement</option>
                )}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#686868] mb-1">Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Godavari Hostel 10 PM Momo Group Cart"
                className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className={postType === 'CAMPUS_EVENT' ? '' : 'sm:col-span-3'}>
              <label className="block text-xs font-bold text-[#686868] mb-1">Link Kitchen (Optional)</label>
              <select
                value={targetRestaurantId}
                onChange={(e) => setTargetRestaurantId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm bg-white"
              >
                <option value="">Any Campus Kitchen</option>
                {ecosystem.restaurants.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            {postType === 'CAMPUS_EVENT' && (
              <>
                <div>
                  <label className="block text-xs font-bold text-[#686868] mb-1">Event Time</label>
                  <input
                    type="text"
                    value={eventTime}
                    onChange={(e) => setEventTime(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#686868] mb-1">Meetup / Pickup Hub</label>
                  <input
                    type="text"
                    value={eventLocation}
                    onChange={(e) => setEventLocation(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm"
                  />
                </div>
              </>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-[#686868] mb-1">Food Coordination Details</label>
            <textarea
              rows={3}
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Share pickup point, split budget, coupon code (GROUP50), or club event timing..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-[#FC4C02] cursor-pointer">
              <Camera size={14} />
              <span>{photoUrl ? 'Food Photo Attached (Change)' : 'Attach Food Photo (Optional)'}</span>
              <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
            </label>
            {photoUrl && (
              <img src={photoUrl} alt="Upload preview" className="w-16 h-12 object-cover rounded-lg border border-black/10" />
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-xl bg-black/5 text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[#FC4C02] text-white text-xs font-bold cursor-pointer"
            >
              Publish to Campus
            </button>
          </div>
        </form>
      )}

      {showPollForm && (
        <form
          onSubmit={handleCreatePoll}
          className="bg-white rounded-[24px] p-6 border border-[#FC4C02]/30 shadow-sm space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-[#242424]">Create Campus Food Poll</h2>
          <input
            type="text"
            required
            value={pollQuestion}
            onChange={(e) => setPollQuestion(e.target.value)}
            placeholder="e.g. Which snack drop should happen tonight at 10 PM?"
            className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 text-sm"
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={pollOpt1}
              onChange={(e) => setPollOpt1(e.target.value)}
              placeholder="Option 1 (e.g. Momos @ ₹75)"
              className="px-3.5 py-2.5 rounded-xl border border-black/15 text-sm"
            />
            <input
              type="text"
              required
              value={pollOpt2}
              onChange={(e) => setPollOpt2(e.target.value)}
              placeholder="Option 2 (e.g. Chicken Roll @ ₹85)"
              className="px-3.5 py-2.5 rounded-xl border border-black/15 text-sm"
            />
            <input
              type="text"
              value={pollOpt3}
              onChange={(e) => setPollOpt3(e.target.value)}
              placeholder="Option 3 (Optional)"
              className="px-3.5 py-2.5 rounded-xl border border-black/15 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowPollForm(false)}
              className="px-4 py-2 rounded-xl bg-black/5 text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[#FC4C02] text-white text-xs font-bold cursor-pointer"
            >
              Launch Poll
            </button>
          </div>
        </form>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {(
          [
            { id: 'ALL', label: 'All Feed' },
            { id: 'HOSTEL_GROUP', label: 'Hostel Group Orders' },
            { id: 'CAMPUS_EVENT', label: 'Campus Events' },
            { id: 'BIRTHDAY_BUNDLE', label: 'Birthday Bundles' },
            { id: 'FOOD_TIP', label: 'Tips' },
            { id: 'ANNOUNCEMENT', label: 'Announcements' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            onClick={() => setPostFilter(tab.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
              postFilter === tab.id ? 'bg-[#242424] text-white' : 'bg-white text-[#686868] border border-black/8'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Campus Feed */}
        <div className="lg:col-span-7 space-y-4">
          <h2 className="font-display text-xl font-bold text-[#242424]">Campus Food Feed</h2>
          {campusPosts.length === 0 ? (
            <div className="bg-white rounded-[22px] p-8 text-center border border-black/5">
              <p className="font-bold text-sm">No matching community posts on {selectedCampus.collegeName}</p>
              <p className="text-xs text-[#686868] mt-1">Start a hostel group order, campus food event, or birthday bundle.</p>
            </div>
          ) : (
            campusPosts.map((post) => {
              const joined = post.joinedUserIds?.includes(currentUser.id);
              const canModerate =
                post.authorId === currentUser.id ||
                currentUser.role === 'CAMPUS_ADMIN' ||
                currentUser.role === 'PLATFORM_ADMIN';

              return (
                <div
                  key={post.id}
                  className="bg-white rounded-[22px] p-5 border border-black/5 shadow-sm space-y-3"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#FC4C02] flex items-center gap-1.5">
                      {post.postType === 'ANNOUNCEMENT' ? (
                        <Megaphone size={14} />
                      ) : post.postType === 'CAMPUS_EVENT' ? (
                        <Calendar size={14} />
                      ) : (
                        <Users size={14} />
                      )}
                      {post.postType.replace(/_/g, ' ')} · {post.hostelTag}
                    </span>
                    {canModerate && (
                      <button
                        onClick={() => deleteCommunityPost(post.id)}
                        className="text-[#686868] hover:text-red-600 cursor-pointer"
                        aria-label="Moderate or remove post"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                  <h3 className="font-bold text-lg text-[#242424]">{post.title}</h3>
                  <p className="text-sm text-[#686868] leading-relaxed">{post.body}</p>
                  {post.photoUrl && (
                    <img
                      src={post.photoUrl}
                      alt={post.title}
                      className="w-full max-h-56 object-cover rounded-2xl border border-black/5"
                    />
                  )}

                  {(post.eventTime || post.eventLocation) && (
                    <div className="flex flex-wrap gap-3 text-xs font-semibold text-[#242424] bg-[#FFF8F4] px-3.5 py-2 rounded-xl">
                      {post.eventTime && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar size={13} className="text-[#FC4C02]" /> {post.eventTime}
                        </span>
                      )}
                      {post.eventLocation && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin size={13} className="text-[#FC4C02]" /> {post.eventLocation}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Shared Group Cart for Hostel Groups & Birthday Bundles */}
                  {(post.postType === 'HOSTEL_GROUP' || post.postType === 'BIRTHDAY_BUNDLE') && (
                    <div className="rounded-2xl bg-[#FFF8F4] p-4 border border-[#FC4C02]/15 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-[#242424]">
                          Shared Group Cart ({(post.groupCartItems || []).length} items · ₹
                          {(post.groupCartItems || []).reduce((s, i) => s + i.price * i.quantity, 0)})
                        </span>
                        {post.groupOrderCompleted && (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#16A36A] font-bold">
                            Group Order Placed
                          </span>
                        )}
                      </div>

                      {(post.groupCartItems || []).length > 0 && (
                        <div className="space-y-1.5 text-xs">
                          {(post.groupCartItems || []).map((entry) => (
                            <div
                              key={entry.id}
                              className="flex items-center justify-between bg-white px-3 py-1.5 rounded-xl border border-black/5"
                            >
                              <span className="text-[#242424]">
                                <strong>{entry.userName}:</strong> {entry.quantity}× {entry.dishName}
                              </span>
                              <span className="font-bold tabular-nums">₹{entry.price * entry.quantity}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {!post.groupOrderCompleted && (
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={
                              groupMenuSelect[post.id] ||
                              ecosystem.menuItems.find(
                                (m) =>
                                  m.isAvailable &&
                                  (!post.targetRestaurantId || m.restaurantId === post.targetRestaurantId)
                              )?.id ||
                              ''
                            }
                            onChange={(e) =>
                              setGroupMenuSelect((prev) => ({ ...prev, [post.id]: e.target.value }))
                            }
                            className="flex-1 min-w-[160px] px-3 py-1.5 rounded-xl border border-black/15 text-xs bg-white"
                          >
                            {ecosystem.menuItems
                              .filter(
                                (m) =>
                                  m.isAvailable &&
                                  (!post.targetRestaurantId || m.restaurantId === post.targetRestaurantId)
                              )
                              .slice(0, 12)
                              .map((m) => (
                                <option key={m.id} value={m.id}>
                                  {m.name} (₹{m.price})
                                </option>
                              ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              const picked =
                                groupMenuSelect[post.id] ||
                                ecosystem.menuItems.find(
                                  (m) =>
                                    m.isAvailable &&
                                    (!post.targetRestaurantId || m.restaurantId === post.targetRestaurantId)
                                )?.id;
                              if (picked) void addGroupCartItem(post.id, picked, 1);
                            }}
                            className="px-3 py-1.5 rounded-xl bg-white border border-[#FC4C02]/30 text-[#FC4C02] text-xs font-bold hover:bg-[#FFF0E8] cursor-pointer"
                          >
                            + Add Dish
                          </button>
                          {(post.groupCartItems || []).length > 0 && (
                            <button
                              type="button"
                              onClick={async () => {
                                const ord = await checkoutGroupOrder(post.id);
                                if (ord) navigate(`/orders/${ord.id}`);
                              }}
                              className="px-3.5 py-1.5 rounded-xl bg-[#FC4C02] text-white text-xs font-bold cursor-pointer"
                            >
                              Checkout Group (Demo)
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="pt-3 border-t border-black/5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-3 text-[#686868]">
                      <span>
                        By {post.authorName} · <strong className="text-[#242424] tabular-nums">{post.memberCount || 1} joined</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => void likeCommunityPost(post.id)}
                        className={`inline-flex items-center gap-1 font-bold cursor-pointer ${
                          (post.likes || []).includes(currentUser.id) ? 'text-[#FC4C02]' : 'text-[#686868]'
                        }`}
                      >
                        <Heart
                          size={13}
                          className={(post.likes || []).includes(currentUser.id) ? 'fill-[#FC4C02]' : ''}
                        />
                        <span className="tabular-nums">{(post.likes || []).length}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setOpenComments((prev) => ({ ...prev, [post.id]: !prev[post.id] }))
                        }
                        className="inline-flex items-center gap-1 font-bold text-[#686868] hover:text-[#242424] cursor-pointer"
                      >
                        <MessageCircle size={13} />
                        <span className="tabular-nums">{(post.comments || []).length}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void reportCommunityPost(post.id, 'Flagged in Campus Community')}
                        className="inline-flex items-center gap-1 text-[#686868] hover:text-red-600 cursor-pointer"
                        title="Report post"
                      >
                        <Flag size={12} />
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {post.targetRestaurantId && (
                        <button
                          onClick={() => navigate(`/restaurants/${post.targetRestaurantId}`)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-black/5 hover:bg-black/10 text-[#242424] font-bold cursor-pointer"
                        >
                          <ShoppingBag size={12} /> Order Menu
                        </button>
                      )}
                      {(post.postType === 'HOSTEL_GROUP' || post.postType === 'CAMPUS_EVENT') && (
                        <button
                          onClick={() => navigate('/campus-crave')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-black/5 hover:bg-black/10 text-[#242424] font-bold cursor-pointer"
                        >
                          <Flame size={12} className="text-[#FC4C02]" /> Crave Pool
                        </button>
                      )}
                      {post.postType !== 'ANNOUNCEMENT' && (
                        <button
                          onClick={() => joinGroupPost(post.id)}
                          disabled={joined}
                          className="px-3.5 py-1.5 rounded-xl bg-[#FFF0E8] hover:bg-[#FC4C02] text-[#FC4C02] hover:text-white font-bold disabled:opacity-60 transition-colors cursor-pointer"
                        >
                          {joined ? 'Joined / RSVP’d' : post.postType === 'CAMPUS_EVENT' ? 'RSVP Event' : 'Join Group'}
                        </button>
                      )}
                    </div>
                  </div>

                  {openComments[post.id] && (
                    <div className="pt-3 border-t border-black/5 space-y-2.5">
                      {(post.comments || []).map((c) => (
                        <div key={c.id} className="text-xs bg-[#FFF8F4] px-3 py-2 rounded-xl">
                          <span className="font-bold text-[#242424]">{c.userName}:</span>{' '}
                          <span className="text-[#686868]">{c.text}</span>
                        </div>
                      ))}
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          const txt = (commentInputs[post.id] || '').trim();
                          if (!txt) return;
                          const ok = await commentCommunityPost(post.id, txt);
                          if (ok) setCommentInputs((prev) => ({ ...prev, [post.id]: '' }));
                        }}
                        className="flex gap-2"
                      >
                        <input
                          type="text"
                          value={commentInputs[post.id] || ''}
                          onChange={(e) =>
                            setCommentInputs((prev) => ({ ...prev, [post.id]: e.target.value }))
                          }
                          placeholder="Add a comment or room drop note..."
                          className="flex-1 px-3 py-1.5 rounded-xl border border-black/15 text-xs focus:outline-none focus:border-[#FC4C02]"
                        />
                        <button
                          type="submit"
                          className="px-3 py-1.5 rounded-xl bg-[#242424] text-white text-xs font-bold cursor-pointer"
                        >
                          Post
                        </button>
                      </form>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Right: Campus Food Polls */}
        <div className="lg:col-span-5 space-y-4">
          <h2 className="font-display text-xl font-bold text-[#242424] flex items-center gap-2">
            <BarChart3 size={18} className="text-[#FC4C02]" /> Live Food Polls
          </h2>
          {campusPolls.length === 0 ? (
            <div className="bg-white rounded-[22px] p-6 border border-black/5 text-sm text-[#686868]">
              No active polls for {selectedCampus.collegeName} right now. Create one above!
            </div>
          ) : (
            campusPolls.map((poll) => {
              const hasVoted = poll.votedUserIds.includes(currentUser.id);
              return (
                <div
                  key={poll.id}
                  className="bg-white rounded-[22px] p-5 border border-black/5 shadow-sm space-y-3"
                >
                  <h3 className="font-bold text-base text-[#242424]">{poll.question}</h3>
                  <div className="space-y-2">
                    {poll.options.map((opt) => {
                      const pct =
                        poll.totalVotes > 0 ? Math.round((opt.votes / poll.totalVotes) * 100) : 0;
                      return (
                        <button
                          key={opt.id}
                          onClick={() => voteOnPoll(poll.id, opt.id)}
                          disabled={hasVoted}
                          className="w-full text-left relative overflow-hidden rounded-xl border border-black/8 p-3 hover:border-[#FC4C02] transition-colors cursor-pointer disabled:cursor-default"
                        >
                          <div
                            className="absolute inset-y-0 left-0 bg-[#FFF0E8] transition-all"
                            style={{ width: `${pct}%` }}
                          />
                          <div className="relative flex items-center justify-between text-xs font-bold tabular-nums">
                            <span>{opt.label}</span>
                            <span className="text-[#FC4C02]">{pct}% ({opt.votes})</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-[#686868] tabular-nums">
                    {poll.totalVotes} total campus votes {hasVoted ? '· You voted' : '· Tap an option to vote'}
                  </p>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
