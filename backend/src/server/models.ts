import mongoose, { Schema, type Model } from 'mongoose';

const baseOptions = {
  versionKey: false as const,
  id: false as const,
  toJSON: {
    virtuals: false as const,
    transform: (_doc: unknown, ret: Record<string, unknown>) => {
      if (ret._id && !ret.id) {
        ret.id = String(ret._id);
      }
      delete ret._id;
      return ret;
    },
  },
};

export interface CampusDoc {
  _id: string;
  id: string;
  collegeName: string;
  campusName: string;
  city: string;
  activeStudents: number;
  hostels: string[];
  pickupHubs: string[];
}

const CampusSchema = new Schema<CampusDoc>(
  {
    _id: { type: String, required: true },
    id: { type: String, required: true, unique: true },
    collegeName: { type: String, required: true, trim: true },
    campusName: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true, index: true },
    activeStudents: { type: Number, default: 1000, min: 0 },
    hostels: { type: [String], default: [] },
    pickupHubs: { type: [String], default: [] },
  },
  { ...baseOptions, timestamps: true }
);

export interface UserDoc {
  _id: string;
  id: string;
  name: string;
  email: string;
  phone?: string;
  passwordHash: string;
  role: 'STUDENT' | 'RESTAURANT_PARTNER' | 'CAMPUS_ADMIN' | 'PLATFORM_ADMIN';
  campusId: string;
  hostelBlock?: string;
  restaurantId?: string;
  dietaryPreference: 'ALL' | 'VEG' | 'NON_VEG';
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
  notificationPreferences?: {
    orderUpdates: boolean;
    campusCraveAlerts: boolean;
    budgetAlerts: boolean;
    communityNotifications: boolean;
    promotionalNotifications: boolean;
  };
  accountDeletionRequestedAt?: string;
  accountDeletionReason?: string;
  partnerAutoAcceptOrders?: boolean;
  adminDigestEnabled?: boolean;
}

const UserSchema = new Schema<UserDoc>(
  {
    _id: { type: String, required: true },
    id: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: {
      type: String,
      enum: ['STUDENT', 'RESTAURANT_PARTNER', 'CAMPUS_ADMIN', 'PLATFORM_ADMIN'],
      default: 'STUDENT',
    },
    campusId: { type: String, required: true, index: true },
    hostelBlock: { type: String },
    restaurantId: { type: String },
    dietaryPreference: { type: String, enum: ['ALL', 'VEG', 'NON_VEG'], default: 'ALL' },
    allergies: { type: [String], default: [] },
    favoriteCuisines: { type: [String], default: [] },
    dailyBudget: { type: Number, default: 150, min: 0 },
    weeklyBudget: { type: Number, default: 700, min: 0 },
    monthlyBudget: { type: Number, default: 2800, min: 0 },
    studentPassActive: { type: Boolean, default: true },
    rewardPoints: { type: Number, default: 100, min: 0 },
    verificationStatus: {
      type: String,
      enum: ['SIMULATED_VERIFIED', 'PENDING'],
      default: 'PENDING',
    },
    emailVerified: { type: Boolean, default: false },
    onboardingComplete: { type: Boolean, default: false },
    collegeIdNumber: { type: String },
    budgetAlertThreshold: { type: Number, default: 80, min: 10, max: 100 },
    notificationsEnabled: { type: Boolean, default: true },
    notificationPreferences: {
      type: {
        orderUpdates: { type: Boolean, default: true },
        campusCraveAlerts: { type: Boolean, default: true },
        budgetAlerts: { type: Boolean, default: true },
        communityNotifications: { type: Boolean, default: true },
        promotionalNotifications: { type: Boolean, default: false },
      },
      default: {
        orderUpdates: true,
        campusCraveAlerts: true,
        budgetAlerts: true,
        communityNotifications: true,
        promotionalNotifications: false,
      },
    },
    accountDeletionRequestedAt: { type: String },
    accountDeletionReason: { type: String },
    partnerAutoAcceptOrders: { type: Boolean, default: false },
    adminDigestEnabled: { type: Boolean, default: true },
  },
  { ...baseOptions, timestamps: true }
);
UserSchema.index({ email: 1 }, { unique: true });
UserSchema.index({ phone: 1 }, { sparse: true });
UserSchema.index({ campusId: 1, role: 1 });

export interface RestaurantDoc {
  _id: string;
  id: string;
  name: string;
  ownerUserId?: string;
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

const RestaurantSchema = new Schema<RestaurantDoc>(
  {
    _id: { type: String, required: true },
    id: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true },
    ownerUserId: { type: String, index: true },
    campusId: { type: String, required: true },
    servedCampusIds: { type: [String], default: [], index: true },
    cuisines: { type: [String], default: [] },
    rating: { type: Number, default: 4.3, min: 0, max: 5 },
    reviewCount: { type: Number, default: 1, min: 0 },
    deliveryEstimate: { type: String, default: '25-30 min' },
    pickupEstimate: { type: String, default: '15 min' },
    isPureVeg: { type: Boolean, default: false },
    priceForTwo: { type: Number, default: 220, min: 1 },
    studentOfferBadge: { type: String, default: 'Student Partner Deal' },
    approved: { type: Boolean, default: false },
    imageUrl: { type: String, required: true },
    tagline: { type: String, default: '' },
    operatingHours: { type: String, default: '10:00 AM – 11:00 PM' },
  },
  { ...baseOptions, timestamps: true }
);
RestaurantSchema.index({ campusId: 1, approved: 1 });

export interface MenuItemDoc {
  _id: string;
  id: string;
  restaurantId: string;
  restaurantName: string;
  campusId: string;
  name: string;
  description: string;
  category: string;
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
  addons?: { id: string; name: string; price: number }[];
}

const MenuAddonSchema = new Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const MenuItemSchema = new Schema<MenuItemDoc>(
  {
    _id: { type: String, required: true },
    id: { type: String, required: true, unique: true },
    restaurantId: { type: String, required: true },
    restaurantName: { type: String, required: true },
    campusId: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    category: { type: String, required: true },
    price: { type: Number, required: true, min: 1 },
    originalPrice: { type: Number, required: true, min: 1 },
    isVeg: { type: Boolean, default: true },
    isAvailable: { type: Boolean, default: true },
    isBestRated: { type: Boolean, default: false },
    isLateNight: { type: Boolean, default: false },
    isCombo: { type: Boolean, default: false },
    rating: { type: Number, default: 4.3, min: 0, max: 5 },
    prepMinutes: { type: Number, default: 15, min: 1 },
    calories: { type: Number, default: 380, min: 0 },
    imageUrl: { type: String },
    studentTag: { type: String },
    addons: { type: [MenuAddonSchema], default: [] },
  },
  { ...baseOptions, timestamps: true }
);
MenuItemSchema.index({ restaurantId: 1, isAvailable: 1 });
MenuItemSchema.index({ campusId: 1, category: 1 });

const CravingParticipantSchema = new Schema(
  {
    userId: { type: String, required: true },
    userName: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1, max: 5 },
    joinedAt: { type: String, required: true },
  },
  { _id: false }
);

export interface CravingDoc {
  _id: string;
  id: string;
  campusId: string;
  creatorId: string;
  creatorName: string;
  dishName: string;
  normalizedDishKey: string;
  category: string;
  maxBudget: number;
  preferredTime: string;
  interestedCount: number;
  participants: { userId: string; userName: string; quantity: number; joinedAt: string }[];
  status: 'GATHERING' | 'OFFER_LIVE' | 'FULFILLED' | 'EXPIRED';
  linkedDropId?: string;
  createdAt: string;
}

const CravingSchema = new Schema<CravingDoc>(
  {
    _id: { type: String, required: true },
    id: { type: String, required: true, unique: true },
    campusId: { type: String, required: true },
    creatorId: { type: String, required: true },
    creatorName: { type: String, required: true },
    dishName: { type: String, required: true, trim: true },
    normalizedDishKey: { type: String, required: true },
    category: { type: String, required: true },
    maxBudget: { type: Number, required: true, min: 20 },
    preferredTime: { type: String, required: true },
    interestedCount: { type: Number, default: 1, min: 1 },
    participants: { type: [CravingParticipantSchema], default: [] },
    status: {
      type: String,
      enum: ['GATHERING', 'OFFER_LIVE', 'FULFILLED', 'EXPIRED'],
      default: 'GATHERING',
    },
    linkedDropId: { type: String },
    createdAt: { type: String, required: true },
  },
  { ...baseOptions }
);
CravingSchema.index({ campusId: 1, status: 1 });
CravingSchema.index({ campusId: 1, normalizedDishKey: 1 });

export interface DemandPoolDoc {
  _id: string;
  id: string;
  campusId: string;
  normalizedDishKey: string;
  dishName: string;
  category: string;
  totalInterested: number;
  avgMaxBudget: number;
  cravingIds: string[];
  linkedDropId?: string;
  status: 'GATHERING' | 'OFFER_LIVE' | 'FULFILLED' | 'EXPIRED';
}

const DemandPoolSchema = new Schema<DemandPoolDoc>(
  {
    _id: { type: String, required: true },
    id: { type: String, required: true, unique: true },
    campusId: { type: String, required: true },
    normalizedDishKey: { type: String, required: true },
    dishName: { type: String, required: true },
    category: { type: String, required: true },
    totalInterested: { type: Number, default: 0, min: 0 },
    avgMaxBudget: { type: Number, default: 100, min: 1 },
    cravingIds: { type: [String], default: [] },
    linkedDropId: { type: String },
    status: {
      type: String,
      enum: ['GATHERING', 'OFFER_LIVE', 'FULFILLED', 'EXPIRED'],
      default: 'GATHERING',
    },
  },
  { ...baseOptions, timestamps: true }
);
DemandPoolSchema.index({ campusId: 1, normalizedDishKey: 1 }, { unique: true });

const DropConfirmationSchema = new Schema(
  {
    id: { type: String, required: true },
    userId: { type: String, required: true },
    userName: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1, max: 4 },
    totalAmount: { type: Number, required: true, min: 1 },
    deliverySlotId: { type: String },
    deliverySlotLabel: { type: String },
    batchId: { type: String },
    orderId: { type: String },
    paymentStatus: {
      type: String,
      enum: ['SIMULATED_HELD', 'SIMULATED_CAPTURED', 'SIMULATED_REFUNDED'],
      default: 'SIMULATED_HELD',
    },
    confirmedAt: { type: String, required: true },
  },
  { _id: false }
);

export interface FoodDropDoc {
  _id: string;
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
  confirmations: {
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
  }[];
  fulfilmentType: 'SHARED_PICKUP' | 'HOSTEL_DROP';
  pickupPoint: string;
  prepStage?: 'PENDING' | 'PREPARING' | 'READY_FOR_PICKUP' | 'COMPLETED';
  expiresAt: string;
  status: 'OPEN' | 'ACTIVATED' | 'COMPLETED' | 'CANCELLED_REFUNDED';
  createdAt: string;
}

const FoodDropSchema = new Schema<FoodDropDoc>(
  {
    _id: { type: String, required: true },
    id: { type: String, required: true, unique: true },
    campusId: { type: String, required: true },
    cravingId: { type: String },
    restaurantId: { type: String, required: true, index: true },
    restaurantName: { type: String, required: true },
    dishName: { type: String, required: true },
    description: { type: String, default: '' },
    offerPrice: { type: Number, required: true, min: 1 },
    originalPrice: { type: Number, required: true, min: 1 },
    minOrders: { type: Number, required: true, min: 2 },
    maxQuantity: { type: Number, default: 60 },
    confirmedCount: { type: Number, default: 0, min: 0 },
    confirmations: { type: [DropConfirmationSchema], default: [] },
    fulfilmentType: { type: String, enum: ['SHARED_PICKUP', 'HOSTEL_DROP'], default: 'SHARED_PICKUP' },
    pickupPoint: { type: String, required: true },
    prepStage: {
      type: String,
      enum: ['PENDING', 'PREPARING', 'READY_FOR_PICKUP', 'COMPLETED'],
      default: 'PENDING',
    },
    expiresAt: { type: String, required: true },
    status: {
      type: String,
      enum: ['OPEN', 'ACTIVATED', 'COMPLETED', 'CANCELLED_REFUNDED'],
      default: 'OPEN',
    },
    createdAt: { type: String, required: true },
  },
  { ...baseOptions }
);
FoodDropSchema.index({ campusId: 1, status: 1, expiresAt: 1 });

const OrderItemSchema = new Schema(
  {
    menuItemId: { type: String, required: true },
    name: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1 },
    isVeg: { type: Boolean, default: true },
    category: { type: String, required: true },
    selectedAddons: { type: [String], default: [] },
  },
  { _id: false }
);

export interface OrderDoc {
  _id: string;
  id: string;
  userId: string;
  userName: string;
  campusId: string;
  campusName?: string;
  restaurantId: string;
  restaurantName: string;
  items: {
    menuItemId: string;
    name: string;
    price: number;
    quantity: number;
    isVeg: boolean;
    category: string;
  }[];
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
  status: 'PLACED' | 'PREPARING' | 'READY_FOR_PICKUP' | 'DELIVERED' | 'CANCELLED';
  isSimulatedDemo: boolean;
  createdAt: string;
  dayLabel: string;
}

const OrderSchema = new Schema<OrderDoc>(
  {
    _id: { type: String, required: true },
    id: { type: String, required: true, unique: true },
    userId: { type: String, required: true },
    userName: { type: String, required: true },
    campusId: { type: String, required: true },
    campusName: { type: String },
    restaurantId: { type: String, required: true },
    restaurantName: { type: String, required: true },
    items: { type: [OrderItemSchema], required: true },
    subtotal: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    regularDeliveryFee: { type: Number, default: 0, min: 0 },
    deliveryFee: { type: Number, default: 0, min: 0 },
    deliverySavings: { type: Number, default: 0, min: 0 },
    deliverySplitCount: { type: Number, default: 1, min: 1 },
    totalAmount: { type: Number, required: true, min: 0 },
    couponCode: { type: String },
    fulfilmentType: { type: String, enum: ['DELIVERY', 'PICKUP'], default: 'DELIVERY' },
    deliveryAddress: { type: String, required: true },
    campusCraveCoordinated: { type: Boolean, default: false },
    deliverySlotId: { type: String, index: true },
    deliverySlotLabel: { type: String },
    batchId: { type: String, index: true },
    batchNumber: { type: Number, min: 1 },
    batchOrderCount: { type: Number, min: 1 },
    batchMaxCapacity: { type: Number, default: 10 },
    estimatedDeliveryWindow: { type: String },
    paymentMethod: {
      type: String,
      enum: ['UPI_DEMO', 'STUDENT_WALLET', 'PAY_AT_PICKUP'],
      default: 'UPI_DEMO',
    },
    paymentStatus: {
      type: String,
      enum: ['SIMULATED_PAID', 'SIMULATED_HELD', 'SIMULATED_REFUNDED'],
      default: 'SIMULATED_PAID',
    },
    linkedDropId: { type: String, index: true },
    status: {
      type: String,
      enum: ['PLACED', 'PREPARING', 'READY_FOR_PICKUP', 'DELIVERED', 'CANCELLED'],
      default: 'PLACED',
    },
    isSimulatedDemo: { type: Boolean, default: true },
    createdAt: { type: String, required: true },
    dayLabel: { type: String, default: 'Today' },
  },
  { ...baseOptions }
);
OrderSchema.index({ userId: 1, createdAt: -1 });
OrderSchema.index({ restaurantId: 1, status: 1 });
OrderSchema.index({ campusId: 1, status: 1 });
OrderSchema.index({ campusId: 1, deliverySlotId: 1 });

export interface PaymentDoc {
  _id: string;
  id: string;
  referenceType: 'ORDER' | 'FOOD_DROP';
  referenceId: string;
  userId: string;
  campusId: string;
  amount: number;
  paymentMethod: string;
  status: 'SIMULATED_HELD' | 'SIMULATED_PAID' | 'SIMULATED_CAPTURED' | 'SIMULATED_REFUNDED';
  createdAt: string;
}

const PaymentSchema = new Schema<PaymentDoc>(
  {
    _id: { type: String, required: true },
    id: { type: String, required: true, unique: true },
    referenceType: { type: String, enum: ['ORDER', 'FOOD_DROP'], required: true },
    referenceId: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    campusId: { type: String, required: true },
    amount: { type: Number, required: true, min: 0 },
    paymentMethod: { type: String, required: true },
    status: {
      type: String,
      enum: ['SIMULATED_HELD', 'SIMULATED_PAID', 'SIMULATED_CAPTURED', 'SIMULATED_REFUNDED'],
      required: true,
    },
    createdAt: { type: String, required: true },
  },
  { ...baseOptions }
);

export interface CouponDoc {
  _id: string;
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

const CouponSchema = new Schema<CouponDoc>(
  {
    _id: { type: String, required: true },
    id: { type: String, required: true, unique: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    title: { type: String, required: true },
    description: { type: String, default: '' },
    discountType: { type: String, enum: ['FLAT', 'PERCENT'], default: 'FLAT' },
    discountValue: { type: Number, required: true, min: 1 },
    minOrderAmount: { type: Number, default: 0, min: 0 },
    maxDiscount: { type: Number, default: 100, min: 1 },
    redemptionLimit: { type: Number, default: 100, min: 1 },
    usedCount: { type: Number, default: 0, min: 0 },
    eligibleRestaurantIds: { type: [String], default: [] },
    expiresAt: { type: String, required: true },
    studentPassOnly: { type: Boolean, default: false },
  },
  { ...baseOptions }
);
CouponSchema.index({ code: 1 }, { unique: true });

export interface RewardLedgerDoc {
  _id: string;
  id: string;
  userId: string;
  delta: number;
  type: 'EARNED' | 'REDEEMED' | 'REFERRAL';
  reason: string;
  createdAt: string;
}

const RewardLedgerSchema = new Schema<RewardLedgerDoc>(
  {
    _id: { type: String, required: true },
    id: { type: String, required: true, unique: true },
    userId: { type: String, required: true, index: true },
    delta: { type: Number, required: true },
    type: { type: String, enum: ['EARNED', 'REDEEMED', 'REFERRAL'], required: true },
    reason: { type: String, required: true },
    createdAt: { type: String, required: true },
  },
  { ...baseOptions }
);

export interface BudgetExpenseDoc {
  _id: string;
  id: string;
  userId: string;
  title: string;
  amount: number;
  category: string;
  createdAt: string;
  dayLabel: string;
}

const BudgetExpenseSchema = new Schema<BudgetExpenseDoc>(
  {
    _id: { type: String, required: true },
    id: { type: String, required: true, unique: true },
    userId: { type: String, required: true, index: true },
    title: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 1 },
    category: { type: String, required: true },
    createdAt: { type: String, required: true },
    dayLabel: { type: String, default: 'Today' },
  },
  { ...baseOptions }
);

export interface CommunityPostDoc {
  _id: string;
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
  comments?: { id: string; userId: string; userName: string; text: string; createdAt: string }[];
  reported?: boolean;
  reportReason?: string;
  groupCartItems?: {
    id: string;
    userId: string;
    userName: string;
    menuItemId: string;
    dishName: string;
    price: number;
    quantity: number;
  }[];
  groupOrderCompleted?: boolean;
  createdAt: string;
}

const CommunityCommentSchema = new Schema(
  {
    id: { type: String, required: true },
    userId: { type: String, required: true },
    userName: { type: String, required: true },
    text: { type: String, required: true },
    createdAt: { type: String, required: true },
  },
  { _id: false }
);

const GroupCartEntrySchema = new Schema(
  {
    id: { type: String, required: true },
    userId: { type: String, required: true },
    userName: { type: String, required: true },
    menuItemId: { type: String, required: true },
    dishName: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const CommunityPostSchema = new Schema<CommunityPostDoc>(
  {
    _id: { type: String, required: true },
    id: { type: String, required: true, unique: true },
    campusId: { type: String, required: true },
    authorId: { type: String, required: true },
    authorName: { type: String, required: true },
    postType: {
      type: String,
      enum: ['HOSTEL_GROUP', 'FOOD_TIP', 'BIRTHDAY_BUNDLE', 'CAMPUS_EVENT', 'ANNOUNCEMENT'],
      required: true,
    },
    title: { type: String, required: true, trim: true },
    body: { type: String, required: true },
    hostelTag: { type: String },
    eventTime: { type: String },
    eventLocation: { type: String },
    targetRestaurantId: { type: String },
    targetRestaurantName: { type: String },
    photoUrl: { type: String },
    memberCount: { type: Number, default: 1 },
    joinedUserIds: { type: [String], default: [] },
    likes: { type: [String], default: [] },
    comments: { type: [CommunityCommentSchema], default: [] },
    reported: { type: Boolean, default: false },
    reportReason: { type: String },
    groupCartItems: { type: [GroupCartEntrySchema], default: [] },
    groupOrderCompleted: { type: Boolean, default: false },
    createdAt: { type: String, required: true },
  },
  { ...baseOptions }
);
CommunityPostSchema.index({ campusId: 1, postType: 1 });

export interface CommunityPollDoc {
  _id: string;
  id: string;
  campusId: string;
  question: string;
  options: { id: string; label: string; votes: number }[];
  votedUserIds: string[];
  totalVotes: number;
  createdAt: string;
}

const PollOptionSchema = new Schema(
  {
    id: { type: String, required: true },
    label: { type: String, required: true },
    votes: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const CommunityPollSchema = new Schema<CommunityPollDoc>(
  {
    _id: { type: String, required: true },
    id: { type: String, required: true, unique: true },
    campusId: { type: String, required: true, index: true },
    question: { type: String, required: true, trim: true },
    options: { type: [PollOptionSchema], required: true },
    votedUserIds: { type: [String], default: [] },
    totalVotes: { type: Number, default: 0, min: 0 },
    createdAt: { type: String, required: true },
  },
  { ...baseOptions }
);

export interface NotificationDoc {
  _id: string;
  id: string;
  userId: string;
  campusId: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

const NotificationSchema = new Schema<NotificationDoc>(
  {
    _id: { type: String, required: true },
    id: { type: String, required: true, unique: true },
    userId: { type: String, required: true },
    campusId: { type: String, required: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    read: { type: Boolean, default: false },
    createdAt: { type: String, required: true },
  },
  { ...baseOptions }
);
NotificationSchema.index({ userId: 1, campusId: 1, createdAt: -1 });

export interface CampaignDoc {
  _id: string;
  id: string;
  title: string;
  description: string;
  campusId: string;
  couponCode?: string;
  status: 'ACTIVE' | 'PAUSED';
  createdAt: string;
}

const CampaignSchema = new Schema<CampaignDoc>(
  {
    _id: { type: String, required: true },
    id: { type: String, required: true, unique: true },
    title: { type: String, required: true },
    description: { type: String, required: true },
    campusId: { type: String, required: true, index: true },
    couponCode: { type: String },
    status: { type: String, enum: ['ACTIVE', 'PAUSED'], default: 'ACTIVE' },
    createdAt: { type: String, required: true },
  },
  { ...baseOptions }
);

export interface SupportTicketDoc {
  _id: string;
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

const SupportTicketSchema = new Schema<SupportTicketDoc>(
  {
    _id: { type: String, required: true },
    id: { type: String, required: true, unique: true },
    userId: { type: String, required: true },
    userName: { type: String, required: true },
    campusId: { type: String, required: true },
    category: {
      type: String,
      enum: ['ORDER_ISSUE', 'CAMPUS_CRAVE_REFUND', 'STUDENT_VERIFICATION', 'PARTNER_ONBOARDING', 'OTHER'],
      default: 'OTHER',
    },
    subject: { type: String, required: true },
    message: { type: String, required: true },
    orderId: { type: String },
    status: { type: String, enum: ['OPEN', 'RESOLVED'], default: 'OPEN' },
    createdAt: { type: String, required: true },
  },
  { ...baseOptions }
);
SupportTicketSchema.index({ userId: 1, campusId: 1, status: 1 });

export interface RefreshTokenDoc {
  _id: string;
  id: string;
  tokenHash: string;
  userId: string;
  familyId: string;
  revokedAt?: Date;
  replacedByHash?: string;
  expiresAt: Date;
  createdAt: Date;
}

const RefreshTokenSchema = new Schema<RefreshTokenDoc>(
  {
    _id: { type: String, required: true },
    id: { type: String, required: true, unique: true },
    tokenHash: { type: String, required: true, unique: true },
    userId: { type: String, required: true, index: true },
    familyId: { type: String, required: true, index: true },
    revokedAt: { type: Date },
    replacedByHash: { type: String },
    expiresAt: { type: Date, required: true },
    createdAt: { type: Date, default: () => new Date() },
  },
  { ...baseOptions }
);
RefreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export interface PasswordResetTokenDoc {
  _id: string;
  id: string;
  tokenHash: string;
  userId: string;
  email: string;
  usedAt?: Date;
  expiresAt: Date;
  createdAt: Date;
}

const PasswordResetTokenSchema = new Schema<PasswordResetTokenDoc>(
  {
    _id: { type: String, required: true },
    id: { type: String, required: true, unique: true },
    tokenHash: { type: String, required: true, unique: true },
    userId: { type: String, required: true, index: true },
    email: { type: String, required: true, lowercase: true },
    usedAt: { type: Date },
    expiresAt: { type: Date, required: true },
    createdAt: { type: Date, default: () => new Date() },
  },
  { ...baseOptions }
);
PasswordResetTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export interface EmailVerifyTokenDoc {
  _id: string;
  id: string;
  tokenHash: string;
  userId: string;
  email: string;
  usedAt?: Date;
  expiresAt: Date;
  createdAt: Date;
}

const EmailVerifyTokenSchema = new Schema<EmailVerifyTokenDoc>(
  {
    _id: { type: String, required: true },
    id: { type: String, required: true, unique: true },
    tokenHash: { type: String, required: true, unique: true },
    userId: { type: String, required: true, index: true },
    email: { type: String, required: true, lowercase: true },
    usedAt: { type: Date },
    expiresAt: { type: Date, required: true },
    createdAt: { type: Date, default: () => new Date() },
  },
  { ...baseOptions }
);
EmailVerifyTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export interface IdempotencyRecordDoc {
  _id: string;
  id: string;
  scope: string;
  actorId: string;
  key: string;
  responseStatus: number;
  responseBody: Record<string, unknown>;
  expiresAt: Date;
  createdAt: Date;
}

const IdempotencyRecordSchema = new Schema<IdempotencyRecordDoc>(
  {
    _id: { type: String, required: true },
    id: { type: String, required: true, unique: true },
    scope: { type: String, required: true },
    actorId: { type: String, required: true },
    key: { type: String, required: true },
    responseStatus: { type: Number, required: true },
    responseBody: { type: Schema.Types.Mixed, required: true },
    expiresAt: { type: Date, required: true },
    createdAt: { type: Date, default: () => new Date() },
  },
  { ...baseOptions }
);
IdempotencyRecordSchema.index({ scope: 1, actorId: 1, key: 1 }, { unique: true });
IdempotencyRecordSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export interface AuditLogDoc {
  _id: string;
  id: string;
  actorId: string;
  actorRole: 'STUDENT' | 'RESTAURANT_PARTNER' | 'CAMPUS_ADMIN' | 'PLATFORM_ADMIN';
  campusId?: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt: string;
}

const AuditLogSchema = new Schema<AuditLogDoc>(
  {
    _id: { type: String, required: true },
    id: { type: String, required: true, unique: true },
    actorId: { type: String, required: true, index: true },
    actorRole: {
      type: String,
      enum: ['STUDENT', 'RESTAURANT_PARTNER', 'CAMPUS_ADMIN', 'PLATFORM_ADMIN'],
      required: true,
    },
    campusId: { type: String, index: true },
    action: { type: String, required: true, index: true },
    targetType: { type: String, required: true },
    targetId: { type: String, required: true },
    summary: { type: String, required: true },
    createdAt: { type: String, required: true, index: true },
  },
  { ...baseOptions }
);
AuditLogSchema.index({ campusId: 1, createdAt: -1 });

export interface FoodReviewDoc {
  _id: string;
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

const FoodReviewSchema = new Schema<FoodReviewDoc>(
  {
    _id: { type: String, required: true },
    id: { type: String, required: true, unique: true },
    orderId: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    userName: { type: String, required: true },
    campusId: { type: String, required: true, index: true },
    restaurantId: { type: String, required: true, index: true },
    restaurantName: { type: String, required: true },
    menuItemId: { type: String, required: true, index: true },
    dishName: { type: String, required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    restaurantRating: { type: Number, min: 1, max: 5 },
    comment: { type: String, required: true, trim: true },
    photoUrl: { type: String },
    partnerReply: { type: String },
    partnerRepliedAt: { type: String },
    reported: { type: Boolean, default: false, index: true },
    reportReason: { type: String },
    moderationStatus: { type: String, enum: ['VISIBLE', 'HIDDEN'], default: 'VISIBLE', index: true },
    isSimulatedDemo: { type: Boolean, default: true },
    createdAt: { type: String, required: true },
    updatedAt: { type: String },
  },
  { ...baseOptions }
);
FoodReviewSchema.index({ orderId: 1, menuItemId: 1, userId: 1 }, { unique: true });

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getOrCreateModel<T>(name: string, schema: Schema<any>): Model<T> {
  return (mongoose.models[name] as Model<T>) || mongoose.model<T>(name, schema);
}

export const CampusModel = getOrCreateModel<CampusDoc>('Campus', CampusSchema);
export const UserModel = getOrCreateModel<UserDoc>('User', UserSchema);
export const RestaurantModel = getOrCreateModel<RestaurantDoc>('Restaurant', RestaurantSchema);
export const MenuItemModel = getOrCreateModel<MenuItemDoc>('MenuItem', MenuItemSchema);
export const CravingModel = getOrCreateModel<CravingDoc>('Craving', CravingSchema);
export const DemandPoolModel = getOrCreateModel<DemandPoolDoc>('DemandPool', DemandPoolSchema);
export const FoodDropModel = getOrCreateModel<FoodDropDoc>('FoodDrop', FoodDropSchema);
export const OrderModel = getOrCreateModel<OrderDoc>('Order', OrderSchema);
export const PaymentModel = getOrCreateModel<PaymentDoc>('Payment', PaymentSchema);
export const CouponModel = getOrCreateModel<CouponDoc>('Coupon', CouponSchema);
export const RewardLedgerModel = getOrCreateModel<RewardLedgerDoc>('RewardLedger', RewardLedgerSchema);
export const BudgetExpenseModel = getOrCreateModel<BudgetExpenseDoc>('BudgetExpense', BudgetExpenseSchema);
export const CommunityPostModel = getOrCreateModel<CommunityPostDoc>('CommunityPost', CommunityPostSchema);
export const CommunityPollModel = getOrCreateModel<CommunityPollDoc>('CommunityPoll', CommunityPollSchema);
export const NotificationModel = getOrCreateModel<NotificationDoc>('Notification', NotificationSchema);
export const CampaignModel = getOrCreateModel<CampaignDoc>('Campaign', CampaignSchema);
export const SupportTicketModel = getOrCreateModel<SupportTicketDoc>('SupportTicket', SupportTicketSchema);
export const RefreshTokenModel = getOrCreateModel<RefreshTokenDoc>('RefreshToken', RefreshTokenSchema);
export const PasswordResetTokenModel = getOrCreateModel<PasswordResetTokenDoc>('PasswordResetToken', PasswordResetTokenSchema);
export const EmailVerifyTokenModel = getOrCreateModel<EmailVerifyTokenDoc>('EmailVerifyToken', EmailVerifyTokenSchema);
export const IdempotencyRecordModel = getOrCreateModel<IdempotencyRecordDoc>('IdempotencyRecord', IdempotencyRecordSchema);
export const AuditLogModel = getOrCreateModel<AuditLogDoc>('AuditLog', AuditLogSchema);
export interface DeliverySlotDoc {
  _id: string;
  id: string;
  campusId: string;
  label: string;
  startHour: number;
  endHour: number;
  isAvailable: boolean;
  confirmedOrdersCount: number;
  expiresAt?: string;
}

const DeliverySlotSchema = new Schema<DeliverySlotDoc>(
  {
    _id: { type: String, required: true },
    id: { type: String, required: true, unique: true },
    campusId: { type: String, required: true, index: true },
    label: { type: String, required: true },
    startHour: { type: Number, required: true, min: 0, max: 23 },
    endHour: { type: Number, required: true, min: 1, max: 24 },
    isAvailable: { type: Boolean, default: true },
    confirmedOrdersCount: { type: Number, default: 0, min: 0 },
    expiresAt: { type: String },
  },
  { ...baseOptions, timestamps: true }
);
DeliverySlotSchema.index({ campusId: 1, startHour: 1 });

export interface DeliveryBatchDoc {
  _id: string;
  id: string;
  campusId: string;
  deliverySlotId: string;
  deliverySlotLabel: string;
  batchNumber: number;
  orderCount: number;
  maxCapacity: number;
  status: 'OPEN' | 'FULL' | 'DISPATCHED';
  orderIds: string[];
  createdAt: string;
  updatedAt?: string;
}

const DeliveryBatchSchema = new Schema<DeliveryBatchDoc>(
  {
    _id: { type: String, required: true },
    id: { type: String, required: true, unique: true },
    campusId: { type: String, required: true, index: true },
    deliverySlotId: { type: String, required: true, index: true },
    deliverySlotLabel: { type: String, required: true },
    batchNumber: { type: Number, required: true, min: 1 },
    orderCount: { type: Number, required: true, default: 0, min: 0, max: 10 },
    maxCapacity: { type: Number, required: true, default: 10, min: 1, max: 10 },
    status: { type: String, enum: ['OPEN', 'FULL', 'DISPATCHED'], default: 'OPEN' },
    orderIds: { type: [String], default: [] },
    createdAt: { type: String, required: true },
    updatedAt: { type: String },
  },
  { ...baseOptions }
);
DeliveryBatchSchema.index({ campusId: 1, deliverySlotId: 1, batchNumber: 1 }, { unique: true });
DeliveryBatchSchema.index({ campusId: 1, deliverySlotId: 1, status: 1, orderCount: 1 });

export const FoodReviewModel = getOrCreateModel<FoodReviewDoc>('FoodReview', FoodReviewSchema);
export const DeliverySlotModel = getOrCreateModel<DeliverySlotDoc>('DeliverySlot', DeliverySlotSchema);
export const DeliveryBatchModel = getOrCreateModel<DeliveryBatchDoc>('DeliveryBatch', DeliveryBatchSchema);
