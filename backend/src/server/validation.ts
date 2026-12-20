import { z } from 'zod';
import { isSafeMediaUrl, sanitizePlainText } from './security.ts';

const safeText = (min: number, max: number) =>
  z
    .string()
    .transform((s) => sanitizePlainText(s, max))
    .pipe(z.string().min(min).max(max));

const optionalSafeText = (max: number) =>
  z
    .string()
    .optional()
    .transform((s) => (typeof s === 'string' ? sanitizePlainText(s, max) : undefined));

export const registerSchema = z.object({
  name: safeText(2, 80),
  email: z.string().trim().toLowerCase().email('Please enter a valid email address.').max(160),
  password: z.string().min(6, 'Password must be at least 6 characters.').max(128),
  campusId: z.string().trim().min(2).max(64).optional(),
  role: optionalSafeText(40),
  collegeIdNumber: optionalSafeText(40),
  restaurantDetails: z
    .object({
      restaurantName: optionalSafeText(120),
      cuisines: optionalSafeText(160),
      isPureVeg: z.boolean().optional(),
      priceForTwo: z.number().finite().min(40).max(5000).optional(),
      tagline: optionalSafeText(200),
      operatingHours: optionalSafeText(80),
      servedCampusIds: z.array(z.string().trim().min(1).max(64)).max(30).optional(),
    })
    .optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please enter a valid email address.').max(160),
  password: z.string().min(1, 'Password is required.').max(128),
});

export const otpSendSchema = z.object({
  phone: z
    .string()
    .trim()
    .regex(/^(?:\+?91)?[6-9]\d{9}$|^\d{10}$/, 'Please enter a valid 10-digit Indian mobile number.'),
});

export const otpVerifySchema = z.object({
  phone: z.string().trim().min(10).max(16),
  otp: z.string().trim().regex(/^\d{4,8}$/, 'OTP must be 4-8 digits.'),
  campusId: z.string().trim().max(64).optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please enter a valid email address.').max(160),
});

export const resetPasswordSchema = z.object({
  resetToken: z.string().trim().max(2048).optional(),
  newPassword: z.string().min(6, 'Password must be at least 6 characters.').max(128),
});

export const profileUpdateSchema = z.object({
  name: optionalSafeText(80),
  campusId: optionalSafeText(64),
  hostelBlock: optionalSafeText(80),
  dietaryPreference: z.enum(['ALL', 'VEG', 'NON_VEG']).optional(),
  allergies: z.array(safeText(1, 40)).max(15).optional(),
  favoriteCuisines: z.array(safeText(1, 40)).max(15).optional(),
  dailyBudget: z.number().finite().min(50).max(5000).optional(),
  weeklyBudget: z.number().finite().min(100).max(20000).optional(),
  monthlyBudget: z.number().finite().min(400).max(80000).optional(),
  budgetAlertThreshold: z.number().finite().min(10).max(100).optional(),
  notificationsEnabled: z.boolean().optional(),
  notificationPreferences: z
    .object({
      orderUpdates: z.boolean(),
      campusCraveAlerts: z.boolean(),
      budgetAlerts: z.boolean(),
      communityNotifications: z.boolean(),
      promotionalNotifications: z.boolean(),
    })
    .optional(),
  collegeIdNumber: optionalSafeText(40),
  onboardingComplete: z.boolean().optional(),
  studentPassActive: z.boolean().optional(),
  partnerAutoAcceptOrders: z.boolean().optional(),
  adminDigestEnabled: z.boolean().optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.').max(128),
  newPassword: z.string().min(6, 'New password must be at least 6 characters.').max(128),
});

export const deleteAccountRequestSchema = z.object({
  confirmText: z.literal('DELETE', { message: 'Type DELETE to confirm account deletion request.' }),
  reason: optionalSafeText(300),
});

export const placeOrderSchema = z.object({
  items: z
    .array(
      z.object({
        menuItemId: z.string().trim().min(1).max(80),
        quantity: z.number().int().min(1).max(20),
        selectedAddonIds: z.array(z.string().trim().min(1).max(60)).max(6).optional(),
      })
    )
    .min(1, 'Cart cannot be empty.')
    .max(40),
  fulfilmentType: z.enum(['DELIVERY', 'PICKUP']).default('DELIVERY'),
  deliveryAddress: optionalSafeText(200).transform((s) => (s && s.length >= 2 ? s : 'Campus Gate Pickup')),
  couponCode: optionalSafeText(40),
  paymentMethod: z.enum(['UPI_DEMO', 'STUDENT_WALLET', 'PAY_AT_PICKUP']).optional(),
  campusId: optionalSafeText(64),
  campusCraveCoordinated: z.boolean().optional(),
  deliverySlotId: optionalSafeText(80),
  idempotencyKey: optionalSafeText(128),
});

export const orderStatusSchema = z.object({
  status: z.enum(['PLACED', 'PREPARING', 'READY_FOR_PICKUP', 'DELIVERED', 'CANCELLED']),
});

export const createCravingSchema = z.object({
  dishName: safeText(2, 120),
  category: safeText(2, 60),
  maxBudget: z.number().finite().min(20).max(2000),
  preferredTime: safeText(2, 80),
  campusId: optionalSafeText(64),
});

export const joinCravingSchema = z.object({
  quantity: z.number().int().min(1).max(5).default(1),
});

export const createFoodDropSchema = z.object({
  campusId: optionalSafeText(64),
  cravingId: optionalSafeText(80),
  restaurantId: z.string().trim().min(1).max(80),
  dishName: safeText(2, 120),
  description: optionalSafeText(300).transform((s) => (s && s.length >= 4 ? s : 'Campus Crave exclusive group offer.')),
  offerPrice: z.number().finite().min(15).max(5000),
  originalPrice: z.number().finite().min(20).max(8000),
  minOrders: z.number().int().min(2).max(200),
  maxQuantity: z.number().int().min(2).max(500).optional(),
  fulfilmentType: z.enum(['SHARED_PICKUP', 'HOSTEL_DROP']).default('SHARED_PICKUP'),
  pickupPoint: safeText(2, 140),
  durationMinutes: z.number().finite().min(10).max(4320).default(120),
});

export const confirmFoodDropSchema = z.object({
  quantity: z.number().int().min(1).max(4).default(1),
  deliverySlotId: optionalSafeText(80),
  idempotencyKey: optionalSafeText(128),
});

export const updateDeliverySlotSchema = z.object({
  isAvailable: z.boolean().optional(),
  expiresAt: z.string().nullable().optional(),
});

export const dropStageSchema = z.object({
  prepStage: z.enum(['PENDING', 'PREPARING', 'READY_FOR_PICKUP', 'COMPLETED']),
});

export const createCouponSchema = z.object({
  code: safeText(3, 32),
  title: safeText(2, 120),
  description: optionalSafeText(240).transform((s) => s || ''),
  discountType: z.enum(['FLAT', 'PERCENT']),
  discountValue: z.number().finite().min(1).max(5000),
  minOrderAmount: z.number().finite().min(0).max(10000),
  maxDiscount: z.number().finite().min(1).max(5000),
  redemptionLimit: z.number().int().min(1).max(100000),
  eligibleRestaurantIds: z.array(z.string().trim().max(80)).max(50).default([]),
  expiresAt: safeText(4, 40),
  studentPassOnly: z.boolean().default(false),
});

export const redeemPointsSchema = z.object({
  pointsCost: z.number().int().min(10).max(50000),
  rewardTitle: safeText(2, 120),
  discountValue: z.number().finite().min(10).max(1000).optional(),
  minOrderAmount: z.number().finite().min(0).max(5000).optional(),
});

export const communityPostSchema = z.object({
  campusId: optionalSafeText(64),
  postType: z.enum(['HOSTEL_GROUP', 'FOOD_TIP', 'BIRTHDAY_BUNDLE', 'CAMPUS_EVENT', 'ANNOUNCEMENT']),
  title: safeText(2, 140),
  body: safeText(4, 800),
  hostelTag: optionalSafeText(80),
  eventTime: optionalSafeText(80),
  eventLocation: optionalSafeText(120),
  targetRestaurantId: optionalSafeText(80),
  targetRestaurantName: optionalSafeText(120),
  photoUrl: z
    .string()
    .optional()
    .refine(
      (u) => !u || u.startsWith('data:image/') || isSafeMediaUrl(u),
      'Photo URL blocked by SSRF security policy.'
    ),
});

export const communityCommentSchema = z.object({
  text: safeText(2, 300),
});

export const groupCartItemSchema = z.object({
  menuItemId: z.string().trim().min(1).max(80),
  quantity: z.number().int().min(1).max(10).default(1),
});

export const communityPollSchema = z.object({
  question: safeText(4, 200),
  options: z
    .array(optionalSafeText(100))
    .transform((arr) => arr.filter((x): x is string => Boolean(x && x.length > 0)))
    .pipe(z.array(z.string().min(1)).min(2).max(6)),
  campusId: optionalSafeText(64),
});

export const pollVoteSchema = z.object({
  optionId: z.string().trim().min(1).max(80),
});

export const budgetExpenseSchema = z.object({
  title: safeText(2, 120),
  amount: z.number().finite().min(1).max(25000),
  category: safeText(2, 60),
});

export const menuItemSchema = z.object({
  id: optionalSafeText(80),
  restaurantId: z.string().trim().min(1).max(80),
  restaurantName: optionalSafeText(120).transform((s) => s || 'Partner Kitchen'),
  campusId: optionalSafeText(64).transform((s) => s || 'iit-madras'),
  name: safeText(2, 120),
  description: optionalSafeText(350).transform((s) => s || ''),
  category: z.enum([
    'Biryani',
    'Dosa & Idli',
    'Parotta & Meals',
    'Fried Rice & Noodles',
    'Burgers & Sandwiches',
    'Pizza',
    'Momos',
    'Snacks & Combos',
    'Juices & Beverages',
  ]),
  price: z.number().finite().min(1).max(5000),
  originalPrice: z.number().finite().min(1).max(10000),
  isVeg: z.boolean().default(true),
  isAvailable: z.boolean().default(true),
  isBestRated: z.boolean().default(false),
  isLateNight: z.boolean().default(false),
  isCombo: z.boolean().default(false),
  rating: z.number().finite().min(0).max(5).default(4.3),
  prepMinutes: z.number().int().min(1).max(180).default(15),
  calories: z.number().int().min(0).max(5000).default(380),
  imageUrl: z
    .string()
    .optional()
    .refine((u) => isSafeMediaUrl(u), 'Image URL blocked by SSRF security policy.'),
  studentTag: optionalSafeText(60),
});

export const restaurantOnboardSchema = z.object({
  name: safeText(2, 120),
  campusId: safeText(2, 64),
  servedCampusIds: z.array(safeText(2, 64)).min(1).max(20),
  cuisines: z.array(safeText(2, 50)).min(1).max(10),
  deliveryEstimate: safeText(2, 60),
  pickupEstimate: safeText(2, 60),
  isPureVeg: z.boolean(),
  priceForTwo: z.number().finite().min(40).max(5000),
  studentOfferBadge: safeText(2, 80),
  imageUrl: z
    .string()
    .refine((u) => isSafeMediaUrl(u), 'Restaurant image URL blocked by SSRF security policy.'),
  tagline: safeText(2, 220),
});

export const restaurantUpdateSchema = z.object({
  tagline: optionalSafeText(220),
  studentOfferBadge: optionalSafeText(80),
  deliveryEstimate: optionalSafeText(60),
  pickupEstimate: optionalSafeText(60),
  operatingHours: optionalSafeText(80),
  priceForTwo: z.number().finite().min(40).max(5000).optional(),
});

export const createReviewSchema = z.object({
  orderId: z.string().trim().min(1).max(80),
  menuItemId: z.string().trim().min(1).max(80),
  rating: z.number().int().min(1).max(5),
  restaurantRating: z.number().int().min(1).max(5).optional(),
  comment: safeText(4, 500),
  photoUrl: z
    .string()
    .optional()
    .refine(
      (u) => !u || /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(u) || isSafeMediaUrl(u),
      'Review photo URL blocked by SSRF security policy.'
    ),
});

export const updateReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  restaurantRating: z.number().int().min(1).max(5).optional(),
  comment: safeText(4, 500),
  photoUrl: z
    .string()
    .optional()
    .refine(
      (u) => !u || /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(u) || isSafeMediaUrl(u),
      'Review photo URL blocked by SSRF security policy.'
    ),
});

export const replyReviewSchema = z.object({
  reply: safeText(2, 400),
});

export const reportContentSchema = z.object({
  reason: optionalSafeText(200).transform((s) => (s && s.length >= 3 ? s : 'Reported for review')),
});

export const moderateReviewSchema = z.object({
  status: z.enum(['VISIBLE', 'HIDDEN']),
});

export const campusSchema = z.object({
  collegeName: safeText(2, 120),
  campusName: safeText(2, 120),
  city: safeText(2, 80),
  activeStudents: z.number().int().min(10).max(500000).default(450),
  hostels: z.array(safeText(1, 80)).min(1).max(50),
  pickupHubs: z.array(safeText(1, 80)).min(1).max(50),
});

export const campusLocationSchema = z.object({
  field: z.enum(['hostels', 'pickupHubs']),
  name: safeText(2, 80),
});

export const campaignSchema = z.object({
  title: safeText(2, 120),
  description: safeText(2, 300),
  campusId: safeText(2, 64),
  couponCode: optionalSafeText(32),
});

export const supportTicketSchema = z.object({
  category: z.enum([
    'ORDER_ISSUE',
    'CAMPUS_CRAVE_REFUND',
    'STUDENT_VERIFICATION',
    'PARTNER_ONBOARDING',
    'OTHER',
  ]),
  subject: safeText(2, 140),
  message: safeText(4, 1000),
  orderId: optionalSafeText(80),
});

export const adminCreateUserSchema = z.object({
  name: safeText(2, 80),
  email: z.string().trim().toLowerCase().email().max(160),
  password: z.string().min(8, 'Admin password must be at least 8 characters.').max(128),
  role: z.enum(['STUDENT', 'RESTAURANT_PARTNER', 'CAMPUS_ADMIN', 'PLATFORM_ADMIN']),
  campusId: safeText(2, 64),
  restaurantId: optionalSafeText(80),
});

export const aiChatSchema = z.object({
  message: safeText(1, 450),
  campusId: optionalSafeText(64),
  dietaryPreference: z.enum(['ALL', 'VEG', 'NON_VEG']).optional(),
  weeklyRemainingBudget: z.number().finite().min(0).max(50000).optional(),
});

export const dishImageUploadSchema = z.object({
  dataUrl: z
    .string()
    .refine(
      (v) => /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(v),
      'Only valid PNG/JPEG/WEBP/GIF base64 images are accepted.'
    )
    .refine((v) => v.length <= 3_500_000, 'Image size must be under 2.5 MB.'),
});
