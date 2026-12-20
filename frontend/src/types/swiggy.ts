export type UserRole = 'STUDENT' | 'RESTAURANT_PARTNER' | 'CAMPUS_ADMIN' | 'PLATFORM_ADMIN';

export type DietaryPreference = 'ALL' | 'VEG' | 'NON_VEG';

export type OrderStatus = 'PLACED' | 'PREPARING' | 'READY_FOR_PICKUP' | 'DELIVERED' | 'CANCELLED';

export type CravingStatus = 'GATHERING' | 'OFFER_LIVE' | 'FULFILLED' | 'EXPIRED';

export type FoodDropStatus = 'OPEN' | 'ACTIVATED' | 'COMPLETED' | 'CANCELLED_REFUNDED';

export interface Campus {
  id: string;
  collegeName: string;
  campusName: string;
  city: string;
  activeStudents: number;
  hostels: string[];
  pickupHubs: string[];
}

export interface NotificationPreferences {
  orderUpdates: boolean;
  campusCraveAlerts: boolean;
  budgetAlerts: boolean;
  communityNotifications: boolean;
  promotionalNotifications: boolean;
}

export interface DemoUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  campusId: string;
  hostelBlock?: string;
  restaurantId?: string;
  dietaryPreference: DietaryPreference;
  allergies?: string[];
  favoriteCuisines?: string[];
  dailyBudget?: number;
  weeklyBudget: number;
  monthlyBudget: number;
  studentPassActive: boolean;
  rewardPoints: number;
  verificationStatus: 'SIMULATED_VERIFIED' | 'PENDING';
  emailVerified?: boolean;
  onboardingComplete: boolean;
  collegeIdNumber?: string;
  budgetAlertThreshold?: number;
  notificationsEnabled?: boolean;
  notificationPreferences?: NotificationPreferences;
  accountDeletionRequestedAt?: string;
  accountDeletionReason?: string;
  partnerAutoAcceptOrders?: boolean;
  adminDigestEnabled?: boolean;
  demoPassword?: string;
}

export interface Restaurant {
  id: string;
  name: string;
  campusId: string;
  servedCampusIds: string[];
  cuisines: string[];
  rating: number;
  reviewCount: number;
  deliveryEstimate: string;
  pickupEstimate: string;
  isPureVeg: boolean;
  priceForTwo: number;
  studentOfferBadge: string;
  approved: boolean;
  imageUrl: string;
  tagline: string;
  operatingHours?: string;
}

export interface MenuAddon {
  id: string;
  name: string;
  price: number;
}

export interface MenuItem {
  id: string;
  restaurantId: string;
  restaurantName: string;
  campusId: string;
  name: string;
  description: string;
  category:
    | 'Biryani'
    | 'Dosa & Idli'
    | 'Parotta & Meals'
    | 'Fried Rice & Noodles'
    | 'Burgers & Sandwiches'
    | 'Pizza'
    | 'Momos'
    | 'Snacks & Combos'
    | 'Juices & Beverages';
  price: number;
  originalPrice: number;
  isVeg: boolean;
  isAvailable: boolean;
  isBestRated: boolean;
  isLateNight: boolean;
  isCombo: boolean;
  rating: number;
  prepMinutes: number;
  calories: number;
  imageUrl?: string;
  studentTag?: string;
  addons?: MenuAddon[];
}

export interface CravingParticipant {
  userId: string;
  userName: string;
  quantity: number;
  joinedAt: string;
}

export interface Craving {
  id: string;
  campusId: string;
  creatorId: string;
  creatorName: string;
  dishName: string;
  category: string;
  maxBudget: number;
  preferredTime: string;
  interestedCount: number;
  participants: CravingParticipant[];
  status: CravingStatus;
  linkedDropId?: string;
  createdAt: string;
}

export interface DropConfirmation {
  id: string;
  userId: string;
  userName: string;
  quantity: number;
  totalAmount: number;
  deliverySlotId?: string;
  deliverySlotLabel?: string;
  batchId?: string;
  orderId?: string;
  paymentStatus: 'SIMULATED_HELD' | 'SIMULATED_CAPTURED' | 'SIMULATED_REFUNDED';
  confirmedAt: string;
}

export interface FoodDrop {
  id: string;
  campusId: string;
  cravingId?: string;
  restaurantId: string;
  restaurantName: string;
  dishName: string;
  description: string;
  offerPrice: number;
  originalPrice: number;
  minOrders: number;
  maxQuantity?: number;
  confirmedCount: number;
  confirmations: DropConfirmation[];
  fulfilmentType: 'SHARED_PICKUP' | 'HOSTEL_DROP';
  pickupPoint: string;
  prepStage?: 'PENDING' | 'PREPARING' | 'READY_FOR_PICKUP' | 'COMPLETED';
  expiresAt: string;
  status: FoodDropStatus;
  createdAt: string;
}

export interface OrderItem {
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
  isVeg: boolean;
  category: string;
  selectedAddons?: string[];
}

export interface DeliverySlot {
  id: string;
  campusId: string;
  label: string;
  startHour: number;
  endHour: number;
  isAvailable: boolean;
  confirmedOrdersCount: number;
  expiresAt?: string;
}

export interface DeliveryBatch {
  id: string;
  campusId: string;
  deliverySlotId: string;
  deliverySlotLabel: string;
  batchNumber: number;
  orderCount: number;
  maxCapacity: number;
  status: 'OPEN' | 'FULL' | 'DISPATCHED';
  orderIds: string[];
  participantCount?: number;
  currentSplitFee?: number;
  includesCurrentUser?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface CampusCravePricingConfig {
  regularDeliveryFee: number;
  campusCraveDeliveryFee: number;
  potentialSavings: number;
  maxBatchSize: number;
  isPrototypePricing: true;
}

export interface Order {
  id: string;
  userId: string;
  userName: string;
  campusId: string;
  campusName?: string;
  restaurantId: string;
  restaurantName: string;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  regularDeliveryFee?: number;
  deliveryFee?: number;
  deliverySavings?: number;
  deliverySplitCount?: number;
  totalAmount: number;
  couponCode?: string;
  fulfilmentType: 'DELIVERY' | 'PICKUP';
  deliveryAddress: string;
  campusCraveCoordinated?: boolean;
  deliverySlotId?: string;
  deliverySlotLabel?: string;
  batchId?: string;
  batchNumber?: number;
  batchOrderCount?: number;
  batchMaxCapacity?: number;
  estimatedDeliveryWindow?: string;
  paymentMethod?: 'UPI_DEMO' | 'STUDENT_WALLET' | 'PAY_AT_PICKUP';
  paymentStatus?: 'SIMULATED_PAID' | 'SIMULATED_HELD' | 'SIMULATED_REFUNDED';
  linkedDropId?: string;
  status: OrderStatus;
  isSimulatedDemo: boolean;
  createdAt: string;
  dayLabel: string;
}

export interface Coupon {
  id: string;
  code: string;
  title: string;
  description: string;
  discountType: 'FLAT' | 'PERCENT';
  discountValue: number;
  minOrderAmount: number;
  maxDiscount: number;
  redemptionLimit: number;
  usedCount: number;
  eligibleRestaurantIds: string[];
  expiresAt: string;
  studentPassOnly: boolean;
}

export interface CommunityComment {
  id: string;
  userId: string;
  userName: string;
  text: string;
  createdAt: string;
}

export interface GroupCartEntry {
  id: string;
  userId: string;
  userName: string;
  menuItemId: string;
  dishName: string;
  price: number;
  quantity: number;
}

export interface CommunityPost {
  id: string;
  campusId: string;
  authorId: string;
  authorName: string;
  postType: 'HOSTEL_GROUP' | 'FOOD_TIP' | 'BIRTHDAY_BUNDLE' | 'CAMPUS_EVENT' | 'ANNOUNCEMENT';
  title: string;
  body: string;
  hostelTag?: string;
  eventTime?: string;
  eventLocation?: string;
  targetRestaurantId?: string;
  targetRestaurantName?: string;
  photoUrl?: string;
  memberCount?: number;
  joinedUserIds?: string[];
  likes?: string[];
  comments?: CommunityComment[];
  reported?: boolean;
  reportReason?: string;
  groupCartItems?: GroupCartEntry[];
  groupOrderCompleted?: boolean;
  createdAt: string;
}

export interface PollOption {
  id: string;
  label: string;
  votes: number;
}

export interface CommunityPoll {
  id: string;
  campusId: string;
  question: string;
  options: PollOption[];
  votedUserIds: string[];
  totalVotes: number;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  campusId: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface FoodReview {
  id: string;
  orderId: string;
  userId: string;
  userName: string;
  campusId: string;
  restaurantId: string;
  restaurantName: string;
  menuItemId: string;
  dishName: string;
  rating: number;
  restaurantRating?: number;
  comment: string;
  photoUrl?: string;
  partnerReply?: string;
  partnerRepliedAt?: string;
  reported?: boolean;
  reportReason?: string;
  moderationStatus: 'VISIBLE' | 'HIDDEN';
  isSimulatedDemo: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface CartItem {
  menuItem: MenuItem;
  quantity: number;
  selectedAddons?: MenuAddon[];
}

export interface BudgetExpense {
  id: string;
  userId: string;
  title: string;
  amount: number;
  category: string;
  createdAt: string;
  dayLabel: string;
}

export interface Campaign {
  id: string;
  title: string;
  description: string;
  campusId: string;
  couponCode?: string;
  status: 'ACTIVE' | 'PAUSED';
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  userId: string;
  userName: string;
  campusId: string;
  category: 'ORDER_ISSUE' | 'CAMPUS_CRAVE_REFUND' | 'STUDENT_VERIFICATION' | 'PARTNER_ONBOARDING' | 'OTHER';
  subject: string;
  message: string;
  orderId?: string;
  status: 'OPEN' | 'RESOLVED';
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  actorRole: UserRole;
  campusId?: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt: string;
}

export interface EcosystemState {
  campuses: Campus[];
  users: DemoUser[];
  restaurants: Restaurant[];
  menuItems: MenuItem[];
  cravings: Craving[];
  foodDrops: FoodDrop[];
  orders: Order[];
  coupons: Coupon[];
  communityPosts: CommunityPost[];
  communityPolls: CommunityPoll[];
  notifications: AppNotification[];
  manualExpenses?: BudgetExpense[];
  campaigns?: Campaign[];
  supportTickets?: SupportTicket[];
  reviews?: FoodReview[];
  auditLogs?: AuditLogEntry[];
  deliverySlots?: DeliverySlot[];
  deliveryBatches?: DeliveryBatch[];
  craveDeliveryPricing?: CampusCravePricingConfig;
}
