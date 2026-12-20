export type ServiceType = 'express' | 'documents' | 'errands' | 'cold';
export type VehicleType = 'motorcycle' | 'sedan' | 'van';
export type PaymentMethod = 'cod' | 'card';
export type OrderStatus = 'pending' | 'picked_up' | 'in_transit' | 'delivered' | 'cancelled';
export type StoreStatus = 'pending' | 'active' | 'inactive';
export type PromoDiscountType = 'percent' | 'fixed';
export type VoiceOrderStatus = 'pending' | 'quoted' | 'converted' | 'cancelled';

export interface PricingConfig {
  id: string;
  pricePerKm: number;
  minFare: number;
  includedKm: number;
  surgeMultiplier: number;
  surgeEnabled: boolean;
  serviceBaseFees: Record<ServiceType, number>;
  vehicleMultipliers: Record<VehicleType, number>;
  updatedAtMs: number;
}

export interface PromoCode {
  code: string;
  title: string;
  discountType: PromoDiscountType;
  discountValue: number;
  minOrderAmount: number;
  maxDiscountAmount: number;
  isActive: boolean;
  expiresAtMs: number;
  usageLimit: number;
  usedCount: number;
  createdBy: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface RegisteredUserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  defaultAddress?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface StaffPermissions {
  viewOverview: boolean;
  manageOrders: boolean;
  viewCouriers: boolean;
  manageStores: boolean;
  moderateReviews: boolean;
}

export interface StaffMember {
  email: string;
  displayName: string;
  roleLabel: string;
  isActive: boolean;
  permissions: StaffPermissions;
  createdBy: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface CityLocation {
  id: string;
  name: string;
  district: string;
  lat: number;
  lng: number;
}

export interface Courier {
  id: string;
  name: string;
  vehicleType: VehicleType;
  vehicleLabel: string;
  cityArea: string;
  avatarUrl: string;
  completedDeliveries: number;
  baseRating: number;
  baseReviews: number;
  currentLat: number;
  currentLng: number;
  isAvailable: boolean;
  isPublic: boolean;
  specialty: string;
  isSuspended?: boolean;
  suspensionReason?: string;
  captainCode?: string;
}

export interface CourierPrivateDetails {
  courierId: string;
  phone: string;
  plateNumber: string;
  vehicleModel: string;
  nationalId: string;
  updatedAtMs: number;
}

export interface CaptainAccount {
  uid: string;
  courierId: string;
  phone: string;
  companyName: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export type WalletTransactionType = 'topup' | 'commission' | 'adjustment';

export interface CaptainWallet {
  courierId: string;
  balance: number;
  totalRecharged: number;
  totalCommissionDeducted: number;
  updatedAtMs: number;
}

export interface WalletTransaction {
  id: string;
  courierId: string;
  courierName: string;
  type: WalletTransactionType;
  amount: number;
  balanceAfter: number;
  commissionRate?: number;
  orderId?: string;
  trackingCode?: string;
  note: string;
  createdBy: string;
  createdAtMs: number;
}

export interface PlatformConfig {
  id: string;
  commissionRatePercent: number;
  updatedAtMs: number;
}

export interface DeliveryOrder {
  id: string;
  trackingCode: string;
  userId: string;
  customerName: string;
  customerPhone: string;
  serviceType: ServiceType;
  vehicleType: VehicleType;
  pickupAddress: string;
  pickupLat: number;
  pickupLng: number;
  dropoffAddress: string;
  dropoffLat: number;
  dropoffLng: number;
  courierId: string;
  courierName: string;
  packageNotes: string;
  paymentMethod: PaymentMethod;
  priceSar: number;
  estimatedMinutes: number;
  status: OrderStatus;
  routeProgress: number;
  hasReview: boolean;
  rejectedCourierIds?: string[];
  promoCode?: string;
  discountAmount?: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface DeliveryReview {
  id: string;
  orderId: string;
  trackingCode: string;
  courierId: string;
  courierName: string;
  userId: string;
  authorName: string;
  deliveryRating: number;
  courierRating: number;
  punctualityRating: number;
  overallRating: number;
  highlights: string[];
  comment: string;
  isPublic: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface CommercialStore {
  id: string;
  userId: string;
  storeName: string;
  ownerName: string;
  phone: string;
  locationAddress: string;
  lat: number;
  lng: number;
  status: StoreStatus;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface VoiceOrder {
  id: string;
  userId: string;
  customerName: string;
  customerPhone: string;
  audioId: string;
  audioUrl: string;
  mimeType: string;
  durationSec: number;
  transcript: string;
  analysisOk: boolean;
  analysisError?: string;
  pickupAddress: string;
  pickupLat: number;
  pickupLng: number;
  dropoffAddress: string;
  dropoffLat: number;
  dropoffLng: number;
  serviceType: ServiceType;
  vehicleType: VehicleType;
  packageNotes: string;
  distanceKm: number;
  estimatedMinutes: number;
  estimatedPriceSar: number;
  quotedPriceSar?: number;
  adminNote?: string;
  status: VoiceOrderStatus;
  orderId?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export const VALIDATION_LIMITS = {
  idMax: 128,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  customerNameMin: 2,
  customerNameMax: 80,
  customerPhoneMin: 6,
  customerPhoneMax: 25,
  addressMin: 3,
  addressMax: 200,
  packageNotesMax: 300,
  authorNameMin: 2,
  authorNameMax: 60,
  commentMin: 3,
  commentMax: 600,
  maxHighlights: 4,
  highlightMaxLen: 40,
  courierPhoneMin: 6,
  courierPhoneMax: 25,
  plateNumberMin: 2,
  plateNumberMax: 30,
  vehicleModelMin: 2,
  vehicleModelMax: 80,
  nationalIdMin: 4,
  nationalIdMax: 30,
  storeNameMin: 2,
  storeNameMax: 100,
  ownerNameMin: 2,
  ownerNameMax: 80,
  storePhoneMin: 6,
  storePhoneMax: 25,
  walletNoteMax: 200,
  walletMaxAmount: 10000000,
  maxCommissionRatePercent: 50,
  suspensionReasonMax: 200,
  staffNameMin: 2,
  staffNameMax: 80,
  staffRoleMax: 60,
  staffEmailMax: 160,
  promoCodeMin: 3,
  promoCodeMax: 24,
  promoCodePattern: /^[A-Z0-9_-]+$/,
  promoTitleMin: 2,
  promoTitleMax: 80,
  promoMaxPercent: 90,
  promoMaxFixed: 2000,
  promoMaxUsageLimit: 100000,
  pricingMaxPerKm: 500,
  pricingMaxBaseFee: 2000,
  pricingMinFareBound: 10,
  pricingMaxFareBound: 10000000,
  pricingMaxIncludedKm: 100,
  pricingMinSurge: 0.5,
  pricingMaxSurge: 3,
  pricingMinVehicleMult: 0.5,
  pricingMaxVehicleMult: 5,
  voiceTranscriptMax: 1000,
  voiceAnalysisErrorMax: 300,
  voiceAdminNoteMax: 300,
  voiceDurationMaxSec: 60,
  voiceAudioIdPattern: /^vo_[a-zA-Z0-9_-]{4,64}$/,
  captainCodePattern: /^[VM]\d{4}$/,
} as const;
