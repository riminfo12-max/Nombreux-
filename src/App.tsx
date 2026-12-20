import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { ArrowRight, ChevronLeft, LogIn, LogOut, Menu, X } from 'lucide-react';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
} from './firebase';
import {
  COURIERS,
  DEFAULT_PRICING_CONFIG,
  NOUAKCHOTT_CENTER,
} from './data/catalog';
import type {
  CaptainAccount,
  CaptainWallet,
  CommercialStore,
  Courier,
  CourierPrivateDetails,
  DeliveryOrder,
  DeliveryReview,
  OrderStatus,
  PricingConfig,
  PromoCode,
  RegisteredUserProfile,
  StaffMember,
  StaffPermissions,
  StoreStatus,
  VehicleType,
  VoiceOrder,
  VoiceOrderStatus,
  WalletTransaction,
  WalletTransactionType,
} from './types';
import { VALIDATION_LIMITS } from './types';
import { useMapsQuotaExceeded } from './utils/mapsQuota';
import {
  generateUniqueCaptainCode,
  getCaptainCodePrefix,
  getEffectiveCaptainCode,
  isValidCaptainCode,
  normalizeCaptainCode,
} from './utils/captainCode';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BookingSection, type CreateOrderInput } from './components/BookingSection';
import {
  VoiceOrderCard,
  type CreateVoiceOrderInput,
} from './components/VoiceOrderCard';
import { TrackingSection } from './components/TrackingSection';
import {
  PostTripReviewModal,
  type ReviewSubmitInput,
} from './components/PostTripReviewModal';
import {
  AdminDashboard,
  type AdminCourierInput,
  type AdminStoreInput,
} from './components/AdminDashboard';
import type { SavePromoCodeInput } from './components/PricingOffersTab';
import type { SaveStaffInput } from './components/StaffManagementTab';
import {
  CaptainDashboard,
  type CaptainSessionState,
  type PersonalCaptainRegisterInput,
} from './components/CaptainDashboard';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

const BOOTSTRAP_ADMIN_EMAIL = 'riminfo12@gmail.com';
const BASELINE_COURIER_IDS = new Set(COURIERS.map((c) => c.id));
const DEFAULT_COMMISSION_RATE_PERCENT = 15;

function timestampToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`;
}

function generateTrackingCode(): string {
  const num = Math.floor(100000 + Math.random() * 900000);
  return `MRS-${num}`;
}

function mapOrderDoc(d: { id: string; data: () => Record<string, unknown> }): DeliveryOrder {
  const data = d.data();
  return {
    id: d.id,
    trackingCode: String(data.trackingCode ?? ''),
    userId: String(data.userId ?? ''),
    customerName: String(data.customerName ?? ''),
    customerPhone: String(data.customerPhone ?? ''),
    serviceType: data.serviceType as DeliveryOrder['serviceType'],
    vehicleType: data.vehicleType as DeliveryOrder['vehicleType'],
    pickupAddress: String(data.pickupAddress ?? ''),
    pickupLat: Number(data.pickupLat ?? NOUAKCHOTT_CENTER.lat),
    pickupLng: Number(data.pickupLng ?? NOUAKCHOTT_CENTER.lng),
    dropoffAddress: String(data.dropoffAddress ?? ''),
    dropoffLat: Number(data.dropoffLat ?? NOUAKCHOTT_CENTER.lat + 0.018),
    dropoffLng: Number(data.dropoffLng ?? NOUAKCHOTT_CENTER.lng - 0.015),
    courierId: String(data.courierId ?? ''),
    courierName: String(data.courierName ?? ''),
    packageNotes: String(data.packageNotes ?? ''),
    paymentMethod: data.paymentMethod as DeliveryOrder['paymentMethod'],
    priceSar: Number(data.priceSar ?? 0),
    estimatedMinutes: Number(data.estimatedMinutes ?? 30),
    status: data.status as OrderStatus,
    routeProgress: Number(data.routeProgress ?? 0),
    hasReview: Boolean(data.hasReview),
    rejectedCourierIds: Array.isArray(data.rejectedCourierIds)
      ? data.rejectedCourierIds.map(String)
      : [],
    promoCode:
      typeof data.promoCode === 'string' && data.promoCode.trim()
        ? data.promoCode
        : undefined,
    discountAmount:
      typeof data.discountAmount === 'number' && Number.isFinite(data.discountAmount)
        ? data.discountAmount
        : undefined,
    createdAtMs: timestampToMs(data.createdAt),
    updatedAtMs: timestampToMs(data.updatedAt),
  };
}

function mapPricingConfigDoc(data: Record<string, unknown>): PricingConfig {
  const num = (val: unknown, fallback: number, min: number, max: number) => {
    const n = Number(val);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
  };
  const fees = (data.serviceBaseFees ?? {}) as Record<string, unknown>;
  const mults = (data.vehicleMultipliers ?? {}) as Record<string, unknown>;
  const minFare = num(
    data.minFare,
    DEFAULT_PRICING_CONFIG.minFare,
    VALIDATION_LIMITS.pricingMinFareBound,
    100000
  );
  const includedKm = num(
    data.includedKm,
    0,
    0,
    VALIDATION_LIMITS.pricingMaxIncludedKm
  );
  return {
    id: 'pricing',
    pricePerKm: num(
      data.pricePerKm,
      DEFAULT_PRICING_CONFIG.pricePerKm,
      1,
      VALIDATION_LIMITS.pricingMaxPerKm
    ),
    minFare,
    includedKm,
    surgeMultiplier: num(
      data.surgeMultiplier,
      DEFAULT_PRICING_CONFIG.surgeMultiplier,
      VALIDATION_LIMITS.pricingMinSurge,
      VALIDATION_LIMITS.pricingMaxSurge
    ),
    surgeEnabled: Boolean(data.surgeEnabled),
    serviceBaseFees: {
      express: num(fees.express, 100, 0, VALIDATION_LIMITS.pricingMaxBaseFee),
      documents: num(fees.documents, 120, 0, VALIDATION_LIMITS.pricingMaxBaseFee),
      errands: num(fees.errands, 90, 0, VALIDATION_LIMITS.pricingMaxBaseFee),
      cold: num(fees.cold, 180, 0, VALIDATION_LIMITS.pricingMaxBaseFee),
    },
    vehicleMultipliers: {
      motorcycle: num(
        mults.motorcycle,
        1,
        VALIDATION_LIMITS.pricingMinVehicleMult,
        VALIDATION_LIMITS.pricingMaxVehicleMult
      ),
      sedan: num(
        mults.sedan,
        1.35,
        VALIDATION_LIMITS.pricingMinVehicleMult,
        VALIDATION_LIMITS.pricingMaxVehicleMult
      ),
      van: num(
        mults.van,
        1.9,
        VALIDATION_LIMITS.pricingMinVehicleMult,
        VALIDATION_LIMITS.pricingMaxVehicleMult
      ),
    },
    updatedAtMs: timestampToMs(data.updatedAt),
  };
}

function mapPromoCodeDoc(d: { id: string; data: () => Record<string, unknown> }): PromoCode {
  const data = d.data();
  return {
    code: String(data.code ?? d.id).toUpperCase(),
    title: String(data.title ?? ''),
    discountType: data.discountType === 'fixed' ? 'fixed' : 'percent',
    discountValue: Number(data.discountValue ?? 0),
    minOrderAmount: Number(data.minOrderAmount ?? 0),
    maxDiscountAmount: Number(data.maxDiscountAmount ?? 0),
    isActive: Boolean(data.isActive),
    expiresAtMs: Number(data.expiresAtMs ?? 0),
    usageLimit: Number(data.usageLimit ?? 0),
    usedCount: Number(data.usedCount ?? 0),
    createdBy: String(data.createdBy ?? ''),
    createdAtMs: timestampToMs(data.createdAt),
    updatedAtMs: timestampToMs(data.updatedAt),
  };
}

function mapReviewDoc(d: { id: string; data: () => Record<string, unknown> }): DeliveryReview {
  const data = d.data();
  return {
    id: d.id,
    orderId: String(data.orderId ?? ''),
    trackingCode: String(data.trackingCode ?? ''),
    courierId: String(data.courierId ?? ''),
    courierName: String(data.courierName ?? ''),
    userId: String(data.userId ?? ''),
    authorName: String(data.authorName ?? ''),
    deliveryRating: Number(data.deliveryRating ?? 5),
    courierRating: Number(data.courierRating ?? 5),
    punctualityRating: Number(data.punctualityRating ?? 5),
    overallRating: Number(data.overallRating ?? 5),
    highlights: Array.isArray(data.highlights) ? data.highlights.map(String) : [],
    comment: String(data.comment ?? ''),
    isPublic: Boolean(data.isPublic),
    createdAtMs: timestampToMs(data.createdAt),
    updatedAtMs: timestampToMs(data.updatedAt),
  };
}

function mapStaffDoc(d: {
  id: string;
  data: () => Record<string, unknown>;
}): StaffMember {
  const data = d.data();
  const permsRaw = (data.permissions ?? {}) as Record<string, unknown>;
  const permissions: StaffPermissions = {
    viewOverview: Boolean(permsRaw.viewOverview),
    manageOrders: Boolean(permsRaw.manageOrders),
    viewCouriers: Boolean(permsRaw.viewCouriers),
    manageStores: Boolean(permsRaw.manageStores),
    moderateReviews: Boolean(permsRaw.moderateReviews),
  };
  return {
    email: String(data.email ?? d.id).toLowerCase(),
    displayName: String(data.displayName ?? ''),
    roleLabel: String(data.roleLabel ?? 'مساعد تشغيلي'),
    isActive: data.isActive === true,
    permissions,
    createdBy: String(data.createdBy ?? ''),
    createdAtMs: timestampToMs(data.createdAt),
    updatedAtMs: timestampToMs(data.updatedAt),
  };
}

function mapStoreDoc(d: { id: string; data: () => Record<string, unknown> }): CommercialStore {
  const data = d.data();
  return {
    id: d.id,
    userId: String(data.userId ?? ''),
    storeName: String(data.storeName ?? ''),
    ownerName: String(data.ownerName ?? ''),
    phone: String(data.phone ?? ''),
    locationAddress: String(data.locationAddress ?? ''),
    lat: Number(data.lat ?? NOUAKCHOTT_CENTER.lat),
    lng: Number(data.lng ?? NOUAKCHOTT_CENTER.lng),
    status: (data.status ?? 'pending') as StoreStatus,
    createdAtMs: timestampToMs(data.createdAt),
    updatedAtMs: timestampToMs(data.updatedAt),
  };
}

function mapWalletDoc(d: { id: string; data: () => Record<string, unknown> }): CaptainWallet {
  const data = d.data();
  return {
    courierId: String(data.courierId ?? d.id),
    balance: Number(data.balance ?? 0),
    totalRecharged: Number(data.totalRecharged ?? 0),
    totalCommissionDeducted: Number(data.totalCommissionDeducted ?? 0),
    updatedAtMs: timestampToMs(data.updatedAt),
  };
}

function mapWalletTransactionDoc(d: {
  id: string;
  data: () => Record<string, unknown>;
}): WalletTransaction {
  const data = d.data();
  return {
    id: d.id,
    courierId: String(data.courierId ?? ''),
    courierName: String(data.courierName ?? ''),
    type: (data.type ?? 'topup') as WalletTransactionType,
    amount: Number(data.amount ?? 0),
    balanceAfter: Number(data.balanceAfter ?? 0),
    commissionRate:
      typeof data.commissionRate === 'number' ? data.commissionRate : undefined,
    orderId: typeof data.orderId === 'string' ? data.orderId : undefined,
    trackingCode:
      typeof data.trackingCode === 'string' ? data.trackingCode : undefined,
    note: String(data.note ?? ''),
    createdBy: String(data.createdBy ?? ''),
    createdAtMs: timestampToMs(data.createdAt),
  };
}

function mapVoiceOrderDoc(d: {
  id: string;
  data: () => Record<string, unknown>;
}): VoiceOrder {
  const data = d.data();
  return {
    id: d.id,
    userId: String(data.userId ?? ''),
    customerName: String(data.customerName ?? ''),
    customerPhone: String(data.customerPhone ?? ''),
    audioId: String(data.audioId ?? ''),
    audioUrl: String(data.audioUrl ?? ''),
    mimeType: String(data.mimeType ?? 'audio/webm'),
    durationSec: Number(data.durationSec ?? 5),
    transcript: String(data.transcript ?? ''),
    analysisOk: Boolean(data.analysisOk),
    analysisError:
      typeof data.analysisError === 'string' && data.analysisError.trim()
        ? data.analysisError
        : undefined,
    pickupAddress: String(data.pickupAddress ?? ''),
    pickupLat: Number(data.pickupLat ?? NOUAKCHOTT_CENTER.lat),
    pickupLng: Number(data.pickupLng ?? NOUAKCHOTT_CENTER.lng),
    dropoffAddress: String(data.dropoffAddress ?? ''),
    dropoffLat: Number(data.dropoffLat ?? NOUAKCHOTT_CENTER.lat + 0.018),
    dropoffLng: Number(data.dropoffLng ?? NOUAKCHOTT_CENTER.lng - 0.015),
    serviceType: (data.serviceType ?? 'express') as VoiceOrder['serviceType'],
    vehicleType: (data.vehicleType ?? 'motorcycle') as VoiceOrder['vehicleType'],
    packageNotes: String(data.packageNotes ?? ''),
    distanceKm: Number(data.distanceKm ?? 0),
    estimatedMinutes: Number(data.estimatedMinutes ?? 20),
    estimatedPriceSar: Number(data.estimatedPriceSar ?? 0),
    quotedPriceSar:
      typeof data.quotedPriceSar === 'number' && Number.isFinite(data.quotedPriceSar)
        ? data.quotedPriceSar
        : undefined,
    adminNote:
      typeof data.adminNote === 'string' && data.adminNote.trim()
        ? data.adminNote
        : undefined,
    status: (data.status ?? 'pending') as VoiceOrderStatus,
    orderId:
      typeof data.orderId === 'string' && data.orderId.trim()
        ? data.orderId
        : undefined,
    createdAtMs: timestampToMs(data.createdAt),
    updatedAtMs: timestampToMs(data.updatedAt),
  };
}

function resolveViewModeFromLocation(): 'customer' | 'captain' | 'admin' {
  if (typeof window === 'undefined') return 'customer';
  const hash = window.location.hash.toLowerCase().replace(/^#\/?/, '').split('?')[0].replace(/\/+$/, '');
  const path = window.location.pathname.toLowerCase().replace(/\/+$/, '');
  const params = new URLSearchParams(window.location.search);
  const viewParam = (params.get('view') || '').toLowerCase();

  if (hash === 'admin' || path === '/admin' || path.endsWith('/admin') || viewParam === 'admin') {
    return 'admin';
  }
  if (hash === 'captain' || path === '/captain' || path.endsWith('/captain') || viewParam === 'captain') {
    return 'captain';
  }
  return 'customer';
}

function AppContent() {
  const [viewMode, setViewMode] = useState<'customer' | 'captain' | 'admin'>(
    resolveViewModeFromLocation
  );

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isCheckingAdmin, setIsCheckingAdmin] = useState(false);
  const [staffProfile, setStaffProfile] = useState<StaffMember | null>(null);
  const [isCheckingStaff, setIsCheckingStaff] = useState(false);
  const [adminStaffMembers, setAdminStaffMembers] = useState<StaffMember[]>([]);
  const [isLoadingAdminStaff, setIsLoadingAdminStaff] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const quotaExceeded = useMapsQuotaExceeded();
  const [isMainDrawerOpen, setIsMainDrawerOpen] = useState(false);
  const [customerSection, setCustomerSection] = useState<
    'order' | 'tracking' | 'voice'
  >('order');

  const [orders, setOrders] = useState<DeliveryOrder[]>([]);
  const [isLoadingOrders, setIsLoadingOrders] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  const [adminOrders, setAdminOrders] = useState<DeliveryOrder[]>([]);
  const [isLoadingAdminOrders, setIsLoadingAdminOrders] = useState(false);

  const [reviews, setReviews] = useState<DeliveryReview[]>([]);

  const [adminReviews, setAdminReviews] = useState<DeliveryReview[]>([]);
  const [isLoadingAdminReviews, setIsLoadingAdminReviews] = useState(false);

  const [firestoreCouriers, setFirestoreCouriers] = useState<Courier[]>([]);
  const [courierPrivateMap, setCourierPrivateMap] = useState<
    Record<string, CourierPrivateDetails>
  >({});

  const [postTripReviewOrderId, setPostTripReviewOrderId] = useState<
    string | null
  >(null);
  const prevCustomerOrderStatusesRef = useRef<Record<string, OrderStatus> | null>(
    null
  );
  const dismissedPostTripOrderIdsRef = useRef<Set<string>>(new Set());
  const [isCreatingOrder, setIsCreatingOrder] = useState(false);

  const [adminStores, setAdminStores] = useState<CommercialStore[]>([]);
  const [isLoadingAdminStores, setIsLoadingAdminStores] = useState(false);

  const [captainAccount, setCaptainAccount] = useState<CaptainAccount | null>(null);
  const [isLoadingCaptainAccount, setIsLoadingCaptainAccount] = useState(false);
  const [ownCaptainCourier, setOwnCaptainCourier] = useState<Courier | null>(null);
  const [ownCaptainPrivate, setOwnCaptainPrivate] =
    useState<CourierPrivateDetails | null>(null);
  const [captainOrders, setCaptainOrders] = useState<DeliveryOrder[]>([]);
  const [captainPendingOrders, setCaptainPendingOrders] = useState<DeliveryOrder[]>([]);
  const [isLoadingCaptainOrders, setIsLoadingCaptainOrders] = useState(false);
  const [captainSession, setCaptainSession] =
    useState<CaptainSessionState | null>(null);

  const [commissionRatePercent, setCommissionRatePercent] = useState<number>(
    DEFAULT_COMMISSION_RATE_PERCENT
  );
  const [pricingConfig, setPricingConfig] = useState<PricingConfig>(
    DEFAULT_PRICING_CONFIG
  );
  const [adminPromoCodes, setAdminPromoCodes] = useState<PromoCode[]>([]);
  const [isLoadingAdminPromos, setIsLoadingAdminPromos] = useState(false);
  const [customerVoiceOrders, setCustomerVoiceOrders] = useState<VoiceOrder[]>([]);
  const [adminVoiceOrders, setAdminVoiceOrders] = useState<VoiceOrder[]>([]);
  const [isLoadingAdminVoiceOrders, setIsLoadingAdminVoiceOrders] = useState(false);
  const [adminWalletsMap, setAdminWalletsMap] = useState<
    Record<string, CaptainWallet>
  >({});
  const [adminWalletTransactions, setAdminWalletTransactions] = useState<
    WalletTransaction[]
  >([]);
  const [ownCaptainWallet, setOwnCaptainWallet] =
    useState<CaptainWallet | null>(null);
  const [captainWalletTransactions, setCaptainWalletTransactions] = useState<
    WalletTransaction[]
  >([]);

  // Quota status is synced globally via useMapsQuotaExceeded() in src/utils/mapsQuota.ts

  // Auth Readiness Gate + Admin Role Verification
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setIsAdmin(false);
        setIsCheckingAdmin(false);
        setStaffProfile(null);
        setIsCheckingStaff(false);
        setCaptainSession(null);
        return;
      }

      const isBootstrapAdmin =
        Boolean(nextUser.emailVerified) &&
        nextUser.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;

      if (isBootstrapAdmin) {
        setIsAdmin(true);
        setIsCheckingAdmin(false);
        setStaffProfile(null);
        setIsCheckingStaff(false);
      } else if (nextUser.emailVerified) {
        setIsCheckingAdmin(true);
        try {
          const adminSnap = await getDoc(doc(db, 'admins', nextUser.uid));
          setIsAdmin(adminSnap.exists());
          if (adminSnap.exists()) {
            setStaffProfile(null);
          }
        } catch {
          setIsAdmin(false);
        } finally {
          setIsCheckingAdmin(false);
        }
      } else {
        setIsAdmin(false);
        setIsCheckingAdmin(false);
        setStaffProfile(null);
        setIsCheckingStaff(false);
      }

      if (nextUser.emailVerified && nextUser.email) {
        try {
          const userRef = doc(db, 'users', nextUser.uid);
          const snap = await getDoc(userRef);
          if (!snap.exists()) {
            const safeName = (nextUser.displayName || 'عميل مرسال').slice(
              0,
              VALIDATION_LIMITS.customerNameMax
            );
            await setDoc(userRef, {
              uid: nextUser.uid,
              displayName: safeName,
              email: nextUser.email.slice(0, 160),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          console.error('User profile sync skipped:', err);
        }
      }
    });
    return unsubscribe;
  }, []);

  // Live Delegated Staff Profile Listener (so Super Admin updates/revocations apply immediately)
  useEffect(() => {
    if (
      !authReady ||
      !user?.uid ||
      !user.emailVerified ||
      !user.email ||
      isAdmin ||
      isCheckingAdmin
    ) {
      if (!user?.uid || isAdmin || !user.emailVerified) {
        setStaffProfile(null);
        setIsCheckingStaff(false);
      }
      return;
    }

    const emailId = user.email.toLowerCase();
    setIsCheckingStaff(true);
    const unsubscribe = onSnapshot(
      doc(db, 'staff', emailId),
      (snap) => {
        if (!snap.exists()) {
          setStaffProfile(null);
        } else {
          setStaffProfile(
            mapStaffDoc({ id: snap.id, data: () => snap.data() })
          );
        }
        setIsCheckingStaff(false);
      },
      () => {
        setStaffProfile(null);
        setIsCheckingStaff(false);
      }
    );

    return unsubscribe;
  }, [authReady, user?.uid, user?.email, user?.emailVerified, isAdmin, isCheckingAdmin]);

  const activeStaffPermissions =
    !isAdmin && staffProfile?.isActive ? staffProfile.permissions : null;
  const canViewOrdersAll =
    isAdmin ||
    Boolean(
      activeStaffPermissions &&
        (activeStaffPermissions.manageOrders ||
          activeStaffPermissions.viewOverview)
    );
  const canViewCouriersAll =
    isAdmin ||
    Boolean(
      activeStaffPermissions &&
        (activeStaffPermissions.viewCouriers ||
          activeStaffPermissions.manageOrders ||
          activeStaffPermissions.viewOverview)
    );
  const canViewStoresAll =
    isAdmin || Boolean(activeStaffPermissions?.manageStores);
  const canViewReviewsAll =
    isAdmin || Boolean(activeStaffPermissions?.moderateReviews);

  // Super Admin All-Staff List Listener
  useEffect(() => {
    if (!authReady || !user?.uid || !isAdmin || viewMode !== 'admin') {
      if (!isAdmin || !user?.uid) {
        setAdminStaffMembers([]);
        setIsLoadingAdminStaff(false);
      }
      return;
    }

    setIsLoadingAdminStaff(true);
    const q = query(collection(db, 'staff'), limit(100));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => mapStaffDoc(d));
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setAdminStaffMembers(list);
        setIsLoadingAdminStaff(false);
      },
      (error) => {
        setIsLoadingAdminStaff(false);
        handleFirestoreError(error, OperationType.LIST, 'staff');
      }
    );

    return unsubscribe;
  }, [authReady, user?.uid, isAdmin, viewMode]);

  // Public/Admin/Staff Couriers Listener (merged with baseline catalog)
  useEffect(() => {
    const q =
      authReady &&
      user?.uid &&
      canViewCouriersAll &&
      (viewMode === 'admin' || viewMode === 'captain')
        ? query(collection(db, 'couriers'), limit(50))
        : query(
            collection(db, 'couriers'),
            where('isPublic', '==', true),
            limit(50)
          );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const docs: Courier[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name ?? ''),
            vehicleType: (data.vehicleType ?? 'motorcycle') as VehicleType,
            vehicleLabel: String(data.vehicleLabel ?? ''),
            cityArea: String(data.cityArea ?? ''),
            avatarUrl: String(data.avatarUrl ?? ''),
            completedDeliveries: Number(data.completedDeliveries ?? 0),
            baseRating: Number(data.baseRating ?? 4.9),
            baseReviews: Number(data.baseReviews ?? 1),
            currentLat: Number(data.currentLat ?? NOUAKCHOTT_CENTER.lat),
            currentLng: Number(data.currentLng ?? NOUAKCHOTT_CENTER.lng),
            isAvailable: Boolean(data.isAvailable),
            isPublic: Boolean(data.isPublic),
            specialty: String(
              data.specialty ?? 'توصيل الطرود داخل مقاطعات نواكشوط'
            ),
            isSuspended: Boolean(data.isSuspended),
            suspensionReason:
              typeof data.suspensionReason === 'string' &&
              data.suspensionReason.trim()
                ? data.suspensionReason.trim()
                : undefined,
            captainCode:
              typeof data.captainCode === 'string' &&
              isValidCaptainCode(normalizeCaptainCode(data.captainCode))
                ? normalizeCaptainCode(data.captainCode)
                : undefined,
          };
        });
        setFirestoreCouriers(docs);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'couriers');
      }
    );
    return unsubscribe;
  }, [authReady, user?.uid, canViewCouriersAll, viewMode]);

  // Admin-Only Courier Private Registration Listener (Phone, Plate Number, National ID)
  useEffect(() => {
    if (
      !authReady ||
      !user?.uid ||
      !isAdmin ||
      (viewMode !== 'admin' && viewMode !== 'captain')
    ) {
      if (!isAdmin || !user?.uid) {
        setCourierPrivateMap({});
      }
      return;
    }

    const q = query(collection(db, 'courierPrivate'), limit(50));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const nextMap: Record<string, CourierPrivateDetails> = {};
        snapshot.docs.forEach((d) => {
          const data = d.data();
          nextMap[d.id] = {
            courierId: String(data.courierId ?? d.id),
            phone: String(data.phone ?? ''),
            plateNumber: String(data.plateNumber ?? ''),
            vehicleModel: String(data.vehicleModel ?? ''),
            nationalId: String(data.nationalId ?? ''),
            updatedAtMs: timestampToMs(data.updatedAt),
          };
        });
        setCourierPrivateMap(nextMap);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'courierPrivate');
      }
    );

    return unsubscribe;
  }, [authReady, user?.uid, isAdmin, viewMode]);

  // Live Customer Orders Listener (strictly gated on authReady + uid)
  useEffect(() => {
    if (!authReady) return;
    if (!user?.uid) {
      setOrders([]);
      setSelectedOrderId(null);
      setIsLoadingOrders(false);
      return;
    }

    setIsLoadingOrders(true);
    const q = query(
      collection(db, 'orders'),
      where('userId', '==', user.uid),
      limit(30)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => mapOrderDoc(d));
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setOrders(list);
        setIsLoadingOrders(false);
      },
      (error) => {
        setIsLoadingOrders(false);
        handleFirestoreError(error, OperationType.LIST, 'orders');
      }
    );

    return unsubscribe;
  }, [authReady, user?.uid]);

  // Admin / Delegated Staff All-Orders Listener
  useEffect(() => {
    if (
      !authReady ||
      !user?.uid ||
      !canViewOrdersAll ||
      (viewMode !== 'admin' && viewMode !== 'captain')
    ) {
      if (!canViewOrdersAll || !user?.uid) {
        setAdminOrders([]);
        setIsLoadingAdminOrders(false);
      }
      return;
    }

    setIsLoadingAdminOrders(true);
    const q = query(collection(db, 'orders'), limit(100));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => mapOrderDoc(d));
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setAdminOrders(list);
        setIsLoadingAdminOrders(false);
      },
      (error) => {
        setIsLoadingAdminOrders(false);
        handleFirestoreError(error, OperationType.LIST, 'orders');
      }
    );

    return unsubscribe;
  }, [authReady, user?.uid, canViewOrdersAll, viewMode]);

  // Public Reviews Listener (zero PII, bounded to 50)
  useEffect(() => {
    const q = query(
      collection(db, 'reviews'),
      where('isPublic', '==', true),
      limit(50)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => mapReviewDoc(d));
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setReviews(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'reviews');
      }
    );

    return unsubscribe;
  }, []);

  // Admin / Delegated Staff All-Reviews Listener
  useEffect(() => {
    if (!authReady || !user?.uid || !canViewReviewsAll || viewMode !== 'admin') {
      if (!canViewReviewsAll || !user?.uid) {
        setAdminReviews([]);
        setIsLoadingAdminReviews(false);
      }
      return;
    }

    setIsLoadingAdminReviews(true);
    const q = query(collection(db, 'reviews'), limit(100));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => mapReviewDoc(d));
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setAdminReviews(list);
        setIsLoadingAdminReviews(false);
      },
      (error) => {
        setIsLoadingAdminReviews(false);
        handleFirestoreError(error, OperationType.LIST, 'reviews');
      }
    );

    return unsubscribe;
  }, [authReady, user?.uid, canViewReviewsAll, viewMode]);

  // Admin / Delegated Staff All-Stores Listener
  useEffect(() => {
    if (!authReady || !user?.uid || !canViewStoresAll || viewMode !== 'admin') {
      if (!canViewStoresAll || !user?.uid) {
        setAdminStores([]);
        setIsLoadingAdminStores(false);
      }
      return;
    }

    setIsLoadingAdminStores(true);
    const q = query(collection(db, 'stores'), limit(100));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => mapStoreDoc(d));
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setAdminStores(list);
        setIsLoadingAdminStores(false);
      },
      (error) => {
        setIsLoadingAdminStores(false);
        handleFirestoreError(error, OperationType.LIST, 'stores');
      }
    );

    return unsubscribe;
  }, [authReady, user?.uid, canViewStoresAll, viewMode]);

  // Personal Captain Account Listener (each captain UID -> dedicated courierId & cargo WhatsApp phone)
  useEffect(() => {
    if (!authReady) return;
    if (!user?.uid) {
      setCaptainAccount(null);
      setIsLoadingCaptainAccount(false);
      return;
    }

    setIsLoadingCaptainAccount(true);
    const unsubscribe = onSnapshot(
      doc(db, 'captainAccounts', user.uid),
      (snap) => {
        if (!snap.exists()) {
          setCaptainAccount(null);
          setIsLoadingCaptainAccount(false);
          return;
        }
        const data = snap.data();
        setCaptainAccount({
          uid: String(data.uid ?? snap.id),
          courierId: String(data.courierId ?? ''),
          phone: String(data.phone ?? ''),
          companyName: String(data.companyName ?? 'cargo'),
          createdAtMs: timestampToMs(data.createdAt),
          updatedAtMs: timestampToMs(data.updatedAt),
        });
        setIsLoadingCaptainAccount(false);
      },
      (error) => {
        setIsLoadingCaptainAccount(false);
        handleFirestoreError(error, OperationType.GET, `captainAccounts/${user.uid}`);
      }
    );

    return unsubscribe;
  }, [authReady, user?.uid]);

  // Owning Captain Courier & Private Profile Listeners (isolated to captainAccount.courierId)
  useEffect(() => {
    if (!authReady || !user?.uid || !captainAccount?.courierId) {
      setOwnCaptainCourier(null);
      setOwnCaptainPrivate(null);
      return;
    }

    const courierId = captainAccount.courierId;
    const unsubCourier = onSnapshot(
      doc(db, 'couriers', courierId),
      (snap) => {
        if (!snap.exists()) {
          setOwnCaptainCourier(null);
          return;
        }
        const data = snap.data();
        setOwnCaptainCourier({
          id: snap.id,
          name: String(data.name ?? ''),
          vehicleType: (data.vehicleType ?? 'motorcycle') as VehicleType,
          vehicleLabel: String(data.vehicleLabel ?? ''),
          cityArea: String(data.cityArea ?? ''),
          avatarUrl: String(data.avatarUrl ?? ''),
          completedDeliveries: Number(data.completedDeliveries ?? 0),
          baseRating: Number(data.baseRating ?? 5),
          baseReviews: Number(data.baseReviews ?? 0),
          currentLat: Number(data.currentLat ?? NOUAKCHOTT_CENTER.lat),
          currentLng: Number(data.currentLng ?? NOUAKCHOTT_CENTER.lng),
          isAvailable: Boolean(data.isAvailable),
          isPublic: Boolean(data.isPublic),
          specialty: String(data.specialty ?? 'توصيل الطرود داخل مقاطعات نواكشوط'),
          isSuspended: Boolean(data.isSuspended),
          suspensionReason:
            typeof data.suspensionReason === 'string' &&
            data.suspensionReason.trim()
              ? data.suspensionReason.trim()
              : undefined,
          captainCode:
            typeof data.captainCode === 'string' &&
            isValidCaptainCode(normalizeCaptainCode(data.captainCode))
              ? normalizeCaptainCode(data.captainCode)
              : undefined,
        });
      },
      () => {
        setOwnCaptainCourier(null);
      }
    );

    const unsubPrivate = onSnapshot(
      doc(db, 'courierPrivate', courierId),
      (snap) => {
        if (!snap.exists()) {
          setOwnCaptainPrivate(null);
          return;
        }
        const data = snap.data();
        setOwnCaptainPrivate({
          courierId: String(data.courierId ?? snap.id),
          phone: String(data.phone ?? ''),
          plateNumber: String(data.plateNumber ?? ''),
          vehicleModel: String(data.vehicleModel ?? ''),
          nationalId: String(data.nationalId ?? ''),
          updatedAtMs: timestampToMs(data.updatedAt),
        });
      },
      () => {
        setOwnCaptainPrivate(null);
      }
    );

    return () => {
      unsubCourier();
      unsubPrivate();
    };
  }, [authReady, user?.uid, captainAccount?.courierId]);

  // Global Platform Commission Rate Listener (Admin & Captain views)
  useEffect(() => {
    if (
      !authReady ||
      !user?.uid ||
      (viewMode !== 'admin' && viewMode !== 'captain')
    ) {
      return;
    }

    const unsubscribe = onSnapshot(
      doc(db, 'appConfig', 'platform'),
      (snap) => {
        if (!snap.exists()) {
          setCommissionRatePercent(DEFAULT_COMMISSION_RATE_PERCENT);
          return;
        }
        const raw = Number(snap.data().commissionRatePercent);
        setCommissionRatePercent(
          Number.isFinite(raw)
            ? Math.max(0, Math.min(VALIDATION_LIMITS.maxCommissionRatePercent, raw))
            : DEFAULT_COMMISSION_RATE_PERCENT
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'appConfig/platform');
      }
    );

    return unsubscribe;
  }, [authReady, user?.uid, viewMode]);

  // Public-read Live Delivery Pricing Config Listener (all views)
  useEffect(() => {
    const unsubscribe = onSnapshot(
      doc(db, 'appConfig', 'pricing'),
      (snap) => {
        if (!snap.exists()) {
          setPricingConfig(DEFAULT_PRICING_CONFIG);
          return;
        }
        setPricingConfig(mapPricingConfigDoc(snap.data()));
      },
      () => {
        // Fallback silently to default pricing if read is temporarily unavailable
        setPricingConfig(DEFAULT_PRICING_CONFIG);
      }
    );
    return unsubscribe;
  }, []);

  // Super Admin Promo Codes Catalog Listener
  useEffect(() => {
    if (!authReady || !user?.uid || !isAdmin || viewMode !== 'admin') {
      if (!isAdmin || !user?.uid) {
        setAdminPromoCodes([]);
      }
      return;
    }

    setIsLoadingAdminPromos(true);
    const promosQ = query(collection(db, 'promoCodes'), limit(100));
    const unsubscribe = onSnapshot(
      promosQ,
      (snapshot) => {
        const list = snapshot.docs.map((d) => mapPromoCodeDoc(d));
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setAdminPromoCodes(list);
        setIsLoadingAdminPromos(false);
      },
      (error) => {
        setIsLoadingAdminPromos(false);
        handleFirestoreError(error, OperationType.LIST, 'promoCodes');
      }
    );
    return unsubscribe;
  }, [authReady, user?.uid, isAdmin, viewMode]);

  // Customer Live Voice Orders Listener (own voice notes + live Admin quotes)
  useEffect(() => {
    if (!authReady || !user?.uid) {
      setCustomerVoiceOrders([]);
      return;
    }
    const q = query(
      collection(db, 'voiceOrders'),
      where('userId', '==', user.uid),
      limit(20)
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => mapVoiceOrderDoc(d));
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setCustomerVoiceOrders(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'voiceOrders');
      }
    );
    return unsubscribe;
  }, [authReady, user?.uid]);

  // Admin & Manage-Orders Staff Voice Orders Queue Listener
  useEffect(() => {
    const canManageVoice = isAdmin || Boolean(activeStaffPermissions?.manageOrders);
    if (!authReady || !user?.uid || !canManageVoice || viewMode !== 'admin') {
      if (!canManageVoice || !user?.uid) {
        setAdminVoiceOrders([]);
        setIsLoadingAdminVoiceOrders(false);
      }
      return;
    }
    setIsLoadingAdminVoiceOrders(true);
    const q = query(collection(db, 'voiceOrders'), limit(50));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => mapVoiceOrderDoc(d));
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setAdminVoiceOrders(list);
        setIsLoadingAdminVoiceOrders(false);
      },
      (error) => {
        setIsLoadingAdminVoiceOrders(false);
        handleFirestoreError(error, OperationType.LIST, 'voiceOrders');
      }
    );
    return unsubscribe;
  }, [authReady, user?.uid, isAdmin, activeStaffPermissions?.manageOrders, viewMode]);

  // Admin All-Captain Wallets & Ledger Listener
  useEffect(() => {
    if (!authReady || !user?.uid || !isAdmin || viewMode !== 'admin') {
      if (!isAdmin || !user?.uid) {
        setAdminWalletsMap({});
        setAdminWalletTransactions([]);
      }
      return;
    }

    const walletsQ = query(collection(db, 'captainWallets'), limit(100));
    const txQ = query(collection(db, 'walletTransactions'), limit(100));

    const unsubWallets = onSnapshot(
      walletsQ,
      (snapshot) => {
        const nextMap: Record<string, CaptainWallet> = {};
        snapshot.docs.forEach((d) => {
          nextMap[d.id] = mapWalletDoc(d);
        });
        setAdminWalletsMap(nextMap);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'captainWallets');
      }
    );

    const unsubTx = onSnapshot(
      txQ,
      (snapshot) => {
        const list = snapshot.docs.map((d) => mapWalletTransactionDoc(d));
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setAdminWalletTransactions(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'walletTransactions');
      }
    );

    return () => {
      unsubWallets();
      unsubTx();
    };
  }, [authReady, user?.uid, isAdmin, viewMode]);

  // Owning Captain Wallet & Ledger Listener
  useEffect(() => {
    if (
      !authReady ||
      !user?.uid ||
      !captainAccount?.courierId ||
      viewMode !== 'captain'
    ) {
      if (!user?.uid || !captainAccount?.courierId) {
        setOwnCaptainWallet(null);
        setCaptainWalletTransactions([]);
      }
      return;
    }

    const courierId = captainAccount.courierId;
    const unsubWallet = onSnapshot(
      doc(db, 'captainWallets', courierId),
      (snap) => {
        if (!snap.exists()) {
          setOwnCaptainWallet(null);
          return;
        }
        setOwnCaptainWallet(mapWalletDoc(snap));
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `captainWallets/${courierId}`);
      }
    );

    const txQ = query(
      collection(db, 'walletTransactions'),
      where('courierId', '==', courierId),
      limit(50)
    );
    const unsubTx = onSnapshot(
      txQ,
      (snapshot) => {
        const list = snapshot.docs.map((d) => mapWalletTransactionDoc(d));
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setCaptainWalletTransactions(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'walletTransactions');
      }
    );

    return () => {
      unsubWallet();
      unsubTx();
    };
  }, [authReady, user?.uid, captainAccount?.courierId, viewMode]);

  // Scoped Personal Captain Orders Listener (assigned orders + live incoming pending orders)
  useEffect(() => {
    if (
      !authReady ||
      !user?.uid ||
      isAdmin ||
      !captainAccount?.courierId ||
      viewMode !== 'captain'
    ) {
      if (!user?.uid || !captainAccount?.courierId) {
        setCaptainOrders([]);
        setCaptainPendingOrders([]);
        setIsLoadingCaptainOrders(false);
      }
      return;
    }

    setIsLoadingCaptainOrders(true);
    const assignedQ = query(
      collection(db, 'orders'),
      where('courierId', '==', captainAccount.courierId),
      limit(50)
    );
    const pendingQ = query(
      collection(db, 'orders'),
      where('status', '==', 'pending'),
      limit(30)
    );

    const unsubAssigned = onSnapshot(
      assignedQ,
      (snapshot) => {
        const list = snapshot.docs.map((d) => mapOrderDoc(d));
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setCaptainOrders(list);
        setIsLoadingCaptainOrders(false);
      },
      (error) => {
        setIsLoadingCaptainOrders(false);
        handleFirestoreError(error, OperationType.LIST, 'orders');
      }
    );

    const unsubPending = onSnapshot(
      pendingQ,
      (snapshot) => {
        const list = snapshot.docs.map((d) => mapOrderDoc(d));
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setCaptainPendingOrders(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      }
    );

    return () => {
      unsubAssigned();
      unsubPending();
    };
  }, [authReady, user?.uid, isAdmin, captainAccount?.courierId, viewMode]);

  const mergedCaptainOrders = useMemo(() => {
    const byId = new Map<string, DeliveryOrder>();
    captainOrders.forEach((o) => byId.set(o.id, o));
    captainPendingOrders.forEach((o) => byId.set(o.id, o));
    const list = Array.from(byId.values());
    list.sort((a, b) => b.createdAtMs - a.createdAtMs);
    return list;
  }, [captainOrders, captainPendingOrders]);

  // Merge baseline catalog couriers with live Firestore couriers + live review ratings
  const couriersWithLiveRatings = useMemo<
    Array<Courier & { liveRating: number; liveReviewCount: number }>
  >(() => {
    const mapById = new Map<string, Courier>();
    COURIERS.forEach((c) => mapById.set(c.id, c));
    firestoreCouriers.forEach((c) => mapById.set(c.id, c));

    const merged = Array.from(mapById.values()).filter((c) => c.isPublic);
    return merged.map((courier) => {
      const courierReviews = reviews.filter((r) => r.courierId === courier.id);
      const totalReviews = courier.baseReviews + courierReviews.length;
      const weightedSum =
        courier.baseRating * courier.baseReviews +
        courierReviews.reduce((acc, r) => acc + r.courierRating, 0);
      const liveRating =
        totalReviews > 0 ? weightedSum / totalReviews : courier.baseRating;
      return {
        ...courier,
        liveRating,
        liveReviewCount: totalReviews,
      };
    });
  }, [firestoreCouriers, reviews]);

  const activeCaptainCourier = useMemo<
    (Courier & { liveRating: number; liveReviewCount: number }) | null
  >(() => {
    if (!captainAccount?.courierId) return null;
    const base =
      couriersWithLiveRatings.find((c) => c.id === captainAccount.courierId) ??
      ownCaptainCourier ??
      COURIERS.find((c) => c.id === captainAccount.courierId) ??
      null;
    if (!base) return null;

    const courierReviews = reviews.filter((r) => r.courierId === base.id);
    const totalReviews = base.baseReviews + courierReviews.length;
    const weightedSum =
      base.baseRating * base.baseReviews +
      courierReviews.reduce((acc, r) => acc + r.courierRating, 0);
    const liveRating = totalReviews > 0 ? weightedSum / totalReviews : base.baseRating;

    return {
      ...base,
      liveRating,
      liveReviewCount: totalReviews,
    };
  }, [captainAccount?.courierId, couriersWithLiveRatings, ownCaptainCourier, reviews]);

  // Automatically prompt customer for rating right after a trip finishes (status -> delivered)
  useEffect(() => {
    if (!authReady || !user?.uid) {
      prevCustomerOrderStatusesRef.current = null;
      setPostTripReviewOrderId(null);
      return;
    }

    const nextMap: Record<string, OrderStatus> = {};
    orders.forEach((o) => {
      nextMap[o.id] = o.status;
    });

    if (prevCustomerOrderStatusesRef.current === null) {
      prevCustomerOrderStatusesRef.current = nextMap;
      return;
    }

    const prevMap = prevCustomerOrderStatusesRef.current;
    prevCustomerOrderStatusesRef.current = nextMap;

    if (viewMode === 'customer') {
      const newlyDelivered = orders.find(
        (o) =>
          o.status === 'delivered' &&
          !o.hasReview &&
          !dismissedPostTripOrderIdsRef.current.has(o.id) &&
          prevMap[o.id] &&
          prevMap[o.id] !== 'delivered'
      );
      if (newlyDelivered) {
        setPostTripReviewOrderId(newlyDelivered.id);
      }
    }
  }, [authReady, user?.uid, orders, viewMode]);

  const activePostTripOrder = useMemo(() => {
    if (!postTripReviewOrderId) return null;
    const found = orders.find((o) => o.id === postTripReviewOrderId) ?? null;
    if (!found || found.status !== 'delivered' || found.hasReview) {
      return null;
    }
    return found;
  }, [orders, postTripReviewOrderId]);

  const handleSignIn = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signInWithGoogle();
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setAuthBusy(true);
    try {
      if (captainSession?.token) {
        await fetch('/api/captain/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${captainSession.token}` },
        }).catch(() => {});
      }
      setCaptainSession(null);
      await signOutUser();
    } finally {
      setAuthBusy(false);
    }
  }, [captainSession?.token]);

  const handleCreateOrder = useCallback(
    async (input: CreateOrderInput) => {
      if (!user) return;
      setIsCreatingOrder(true);
      const orderId = generateId('ord');
      const trackingCode = generateTrackingCode();
      const path = `orders/${orderId}`;

      try {
        const cleanPromoCode =
          input.promoCode &&
          VALIDATION_LIMITS.promoCodePattern.test(input.promoCode)
            ? input.promoCode
            : '';
        const orderPayload: Record<string, unknown> = {
          id: orderId,
          trackingCode,
          userId: user.uid,
          customerName: input.customerName.slice(0, VALIDATION_LIMITS.customerNameMax),
          customerPhone: input.customerPhone.slice(0, VALIDATION_LIMITS.customerPhoneMax),
          serviceType: input.serviceType,
          vehicleType: input.vehicleType,
          pickupAddress: input.pickupAddress.slice(0, VALIDATION_LIMITS.addressMax),
          pickupLat: input.pickupLat,
          pickupLng: input.pickupLng,
          dropoffAddress: input.dropoffAddress.slice(0, VALIDATION_LIMITS.addressMax),
          dropoffLat: input.dropoffLat,
          dropoffLng: input.dropoffLng,
          courierId: input.courierId,
          courierName: input.courierName.slice(0, VALIDATION_LIMITS.customerNameMax),
          packageNotes: input.packageNotes.slice(0, VALIDATION_LIMITS.packageNotesMax),
          paymentMethod: input.paymentMethod,
          priceSar: input.priceSar,
          estimatedMinutes: input.estimatedMinutes,
          status: 'pending',
          routeProgress: 0,
          hasReview: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        if (cleanPromoCode) {
          orderPayload.promoCode = cleanPromoCode;
          orderPayload.discountAmount = Math.max(
            0,
            Math.min(
              VALIDATION_LIMITS.pricingMaxFareBound,
              Math.round(input.discountAmount ?? 0)
            )
          );
          await runTransaction(db, async (tx) => {
            const promoRef = doc(db, 'promoCodes', cleanPromoCode);
            const promoSnap = await tx.get(promoRef);
            if (!promoSnap.exists()) {
              throw new Error('كود الخصم لم يعد موجوداً.');
            }
            const pData = promoSnap.data();
            const isActive = Boolean(pData.isActive);
            const expiresAtMs = Number(pData.expiresAtMs ?? 0);
            const usageLimit = Number(pData.usageLimit ?? 0);
            const usedCount = Number(pData.usedCount ?? 0);
            if (!isActive || (expiresAtMs > 0 && Date.now() > expiresAtMs)) {
              throw new Error('انتهت صلاحية كود الخصم أو تم إيقافه.');
            }
            if (usageLimit > 0 && usedCount >= usageLimit) {
              throw new Error('تم استنفاد العدد المسموح لاستخدام هذا الكود.');
            }
            tx.update(promoRef, {
              usedCount: usedCount + 1,
              updatedAt: serverTimestamp(),
            });
            tx.set(doc(db, 'orders', orderId), orderPayload);
          });
        } else {
          await setDoc(doc(db, 'orders', orderId), orderPayload);
        }
        setSelectedOrderId(orderId);
      } catch (error) {
        if (error instanceof Error && /كود الخصم|استنفاد/.test(error.message)) {
          throw error;
        }
        handleFirestoreError(error, OperationType.CREATE, path);
      } finally {
        setIsCreatingOrder(false);
      }
    },
    [user]
  );

  const handleAdvanceOrderStatus = useCallback(
    async (order: DeliveryOrder) => {
      let nextStatus: OrderStatus | null = null;
      let nextProgress = order.routeProgress;

      if (order.status === 'pending') {
        nextStatus = 'picked_up';
        nextProgress = 25;
      } else if (order.status === 'picked_up') {
        nextStatus = 'in_transit';
        nextProgress = 60;
      } else if (order.status === 'in_transit') {
        nextStatus = 'delivered';
        nextProgress = 100;
      }
      if (!nextStatus) return;

      const path = `orders/${order.id}`;
      try {
        if (
          nextStatus === 'delivered' &&
          user &&
          order.courierId &&
          order.courierId !== 'unassigned'
        ) {
          await runTransaction(db, async (tx) => {
            const orderRef = doc(db, 'orders', order.id);
            const cfgRef = doc(db, 'appConfig', 'platform');
            const walletRef = doc(db, 'captainWallets', order.courierId);
            const commTxId = `comm_${order.id}`;
            const commTxRef = doc(db, 'walletTransactions', commTxId);

            const [orderSnap, cfgSnap, walletSnap, commSnap] = await Promise.all([
              tx.get(orderRef),
              tx.get(cfgRef),
              tx.get(walletRef),
              tx.get(commTxRef),
            ]);

            if (!orderSnap.exists()) return;

            const activeRateRaw = cfgSnap.exists()
              ? Number(cfgSnap.data().commissionRatePercent)
              : DEFAULT_COMMISSION_RATE_PERCENT;
            const activeRate = Number.isFinite(activeRateRaw)
              ? Math.max(
                  0,
                  Math.min(VALIDATION_LIMITS.maxCommissionRatePercent, activeRateRaw)
                )
              : DEFAULT_COMMISSION_RATE_PERCENT;

            const commissionAmount =
              activeRate > 0 && order.priceSar > 0
                ? Math.max(1, Math.round((order.priceSar * activeRate) / 100))
                : 0;

            tx.update(orderRef, {
              status: 'delivered',
              routeProgress: 100,
              updatedAt: serverTimestamp(),
            });

            if (!commSnap.exists() && commissionAmount > 0) {
              const prevBalance = walletSnap.exists()
                ? Number(walletSnap.data().balance ?? 0)
                : 0;
              const prevDeducted = walletSnap.exists()
                ? Number(walletSnap.data().totalCommissionDeducted ?? 0)
                : 0;
              const nextBalance = prevBalance - commissionAmount;
              const nextDeducted = prevDeducted + commissionAmount;

              if (walletSnap.exists()) {
                tx.update(walletRef, {
                  balance: nextBalance,
                  totalCommissionDeducted: nextDeducted,
                  updatedAt: serverTimestamp(),
                });
              } else {
                tx.set(walletRef, {
                  courierId: order.courierId,
                  balance: nextBalance,
                  totalRecharged: 0,
                  totalCommissionDeducted: nextDeducted,
                  updatedAt: serverTimestamp(),
                });
              }

              tx.set(commTxRef, {
                id: commTxId,
                courierId: order.courierId,
                courierName: (order.courierName || 'كابتن مرسال').slice(
                  0,
                  VALIDATION_LIMITS.customerNameMax
                ),
                type: 'commission',
                amount: commissionAmount,
                balanceAfter: nextBalance,
                commissionRate: activeRate,
                orderId: order.id,
                trackingCode: order.trackingCode,
                note: `اقتطاع عمولة (${activeRate}٪) عن رحلة ${order.trackingCode}`.slice(
                  0,
                  VALIDATION_LIMITS.walletNoteMax
                ),
                createdBy: user.uid,
                createdAt: serverTimestamp(),
              });
            }
          });
        } else {
          await updateDoc(doc(db, 'orders', order.id), {
            status: nextStatus,
            routeProgress: nextProgress,
            updatedAt: serverTimestamp(),
          });
        }
        if (nextStatus === 'delivered' && viewMode === 'customer') {
          dismissedPostTripOrderIdsRef.current.delete(order.id);
          setPostTripReviewOrderId(order.id);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [user, viewMode]
  );

  const handleCancelOrder = useCallback(async (order: DeliveryOrder) => {
    if (order.status !== 'pending') return;
    const path = `orders/${order.id}`;
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }, []);

  const handleCreateReview = useCallback(
    async (input: ReviewSubmitInput) => {
      if (!user) return;
      const reviewId = generateId('rev');
      const overallRating =
        Math.round(
          ((input.deliveryRating + input.courierRating + input.punctualityRating) / 3) *
            10
        ) / 10;
      const safeHighlights = input.highlights
        .slice(0, VALIDATION_LIMITS.maxHighlights)
        .map((h) => h.slice(0, VALIDATION_LIMITS.highlightMaxLen));

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'reviews', reviewId), {
          id: reviewId,
          orderId: input.orderId,
          trackingCode: input.trackingCode,
          courierId: input.courierId,
          courierName: input.courierName.slice(0, VALIDATION_LIMITS.customerNameMax),
          userId: user.uid,
          authorName: input.authorName.slice(0, VALIDATION_LIMITS.authorNameMax),
          deliveryRating: input.deliveryRating,
          courierRating: input.courierRating,
          punctualityRating: input.punctualityRating,
          overallRating,
          highlights: safeHighlights,
          comment: input.comment.slice(0, VALIDATION_LIMITS.commentMax),
          isPublic: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        batch.update(doc(db, 'orders', input.orderId), {
          hasReview: true,
          updatedAt: serverTimestamp(),
        });

        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `reviews/${reviewId}`);
      }
    },
    [user]
  );

  const handleDeleteReview = useCallback(async (reviewId: string) => {
    try {
      await deleteDoc(doc(db, 'reviews', reviewId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `reviews/${reviewId}`);
    }
  }, []);

  // Admin Mutations
  const handleUpdateOrderAdmin = useCallback(
    async (
      orderId: string,
      updates: {
        status: OrderStatus;
        routeProgress: number;
        courierId: string;
        courierName: string;
      }
    ) => {
      const path = `orders/${orderId}`;
      try {
        if (
          updates.status === 'delivered' &&
          user &&
          updates.courierId &&
          updates.courierId !== 'unassigned'
        ) {
          await runTransaction(db, async (tx) => {
            const orderRef = doc(db, 'orders', orderId);
            const cfgRef = doc(db, 'appConfig', 'platform');
            const walletRef = doc(db, 'captainWallets', updates.courierId);
            const commTxId = `comm_${orderId}`;
            const commTxRef = doc(db, 'walletTransactions', commTxId);

            const [orderSnap, cfgSnap, walletSnap, commSnap] = await Promise.all([
              tx.get(orderRef),
              tx.get(cfgRef),
              tx.get(walletRef),
              tx.get(commTxRef),
            ]);

            if (!orderSnap.exists()) return;
            const orderData = orderSnap.data();
            const orderPrice = Number(orderData.priceSar ?? 0);
            const trackingCode = String(orderData.trackingCode ?? '');

            const activeRateRaw = cfgSnap.exists()
              ? Number(cfgSnap.data().commissionRatePercent)
              : DEFAULT_COMMISSION_RATE_PERCENT;
            const activeRate = Number.isFinite(activeRateRaw)
              ? Math.max(
                  0,
                  Math.min(VALIDATION_LIMITS.maxCommissionRatePercent, activeRateRaw)
                )
              : DEFAULT_COMMISSION_RATE_PERCENT;

            const commissionAmount =
              activeRate > 0 && orderPrice > 0
                ? Math.max(1, Math.round((orderPrice * activeRate) / 100))
                : 0;

            tx.update(orderRef, {
              status: updates.status,
              routeProgress: Math.max(
                0,
                Math.min(100, Math.round(updates.routeProgress))
              ),
              courierId: updates.courierId,
              courierName: updates.courierName.slice(
                0,
                VALIDATION_LIMITS.customerNameMax
              ),
              updatedAt: serverTimestamp(),
            });

            if (!commSnap.exists() && commissionAmount > 0) {
              const prevBalance = walletSnap.exists()
                ? Number(walletSnap.data().balance ?? 0)
                : 0;
              const prevDeducted = walletSnap.exists()
                ? Number(walletSnap.data().totalCommissionDeducted ?? 0)
                : 0;
              const nextBalance = prevBalance - commissionAmount;
              const nextDeducted = prevDeducted + commissionAmount;

              if (walletSnap.exists()) {
                tx.update(walletRef, {
                  balance: nextBalance,
                  totalCommissionDeducted: nextDeducted,
                  updatedAt: serverTimestamp(),
                });
              } else {
                tx.set(walletRef, {
                  courierId: updates.courierId,
                  balance: nextBalance,
                  totalRecharged: 0,
                  totalCommissionDeducted: nextDeducted,
                  updatedAt: serverTimestamp(),
                });
              }

              tx.set(commTxRef, {
                id: commTxId,
                courierId: updates.courierId,
                courierName: updates.courierName.slice(
                  0,
                  VALIDATION_LIMITS.customerNameMax
                ),
                type: 'commission',
                amount: commissionAmount,
                balanceAfter: nextBalance,
                commissionRate: activeRate,
                orderId,
                trackingCode: trackingCode.slice(0, 24),
                note: `اقتطاع عمولة (${activeRate}٪) عن رحلة ${trackingCode}`.slice(
                  0,
                  VALIDATION_LIMITS.walletNoteMax
                ),
                createdBy: user.uid,
                createdAt: serverTimestamp(),
              });
            }
          });
        } else {
          await updateDoc(doc(db, 'orders', orderId), {
            status: updates.status,
            routeProgress: Math.max(0, Math.min(100, Math.round(updates.routeProgress))),
            courierId: updates.courierId,
            courierName: updates.courierName.slice(0, VALIDATION_LIMITS.customerNameMax),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const handleUpdateCommissionRateAdmin = useCallback(
    async (ratePercent: number) => {
      const cleanRate = Math.max(
        0,
        Math.min(
          VALIDATION_LIMITS.maxCommissionRatePercent,
          Math.round(ratePercent * 10) / 10
        )
      );
      const path = 'appConfig/platform';
      try {
        await setDoc(doc(db, 'appConfig', 'platform'), {
          id: 'platform',
          commissionRatePercent: cleanRate,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    []
  );

  const handleWalletOperationAdmin = useCallback(
    async (input: {
      courierId: string;
      courierName: string;
      type: 'topup' | 'commission';
      amount: number;
      note: string;
    }) => {
      if (!user) return;
      const cleanAmount = Math.round(Number(input.amount));
      if (
        !Number.isFinite(cleanAmount) ||
        cleanAmount <= 0 ||
        cleanAmount > VALIDATION_LIMITS.walletMaxAmount
      ) {
        throw new Error('يرجى إدخال مبلغ صحيح أكبر من 0.');
      }
      const path = `captainWallets/${input.courierId}`;
      const txId = generateId('wtx');
      try {
        await runTransaction(db, async (tx) => {
          const walletRef = doc(db, 'captainWallets', input.courierId);
          const walletSnap = await tx.get(walletRef);

          const prevBalance = walletSnap.exists()
            ? Number(walletSnap.data().balance ?? 0)
            : 0;
          const prevRecharged = walletSnap.exists()
            ? Number(walletSnap.data().totalRecharged ?? 0)
            : 0;
          const prevDeducted = walletSnap.exists()
            ? Number(walletSnap.data().totalCommissionDeducted ?? 0)
            : 0;

          const isTopup = input.type === 'topup';
          const nextBalance = isTopup
            ? prevBalance + cleanAmount
            : prevBalance - cleanAmount;
          const nextRecharged = isTopup ? prevRecharged + cleanAmount : prevRecharged;
          const nextDeducted = isTopup ? prevDeducted : prevDeducted + cleanAmount;

          if (walletSnap.exists()) {
            tx.update(walletRef, {
              balance: nextBalance,
              totalRecharged: nextRecharged,
              totalCommissionDeducted: nextDeducted,
              updatedAt: serverTimestamp(),
            });
          } else {
            tx.set(walletRef, {
              courierId: input.courierId,
              balance: nextBalance,
              totalRecharged: nextRecharged,
              totalCommissionDeducted: nextDeducted,
              updatedAt: serverTimestamp(),
            });
          }

          const defaultNote = isTopup
            ? `شحن رصيد من الإدارة (+${cleanAmount} أوقية)`
            : `اقتطاع عمولة إدارية (-${cleanAmount} أوقية)`;

          tx.set(doc(db, 'walletTransactions', txId), {
            id: txId,
            courierId: input.courierId,
            courierName: (input.courierName || 'كابتن مرسال').slice(
              0,
              VALIDATION_LIMITS.customerNameMax
            ),
            type: input.type,
            amount: cleanAmount,
            balanceAfter: nextBalance,
            note: (input.note.trim() || defaultNote).slice(
              0,
              VALIDATION_LIMITS.walletNoteMax
            ),
            createdBy: user.uid,
            createdAt: serverTimestamp(),
          });
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [user]
  );

  const handleDeleteOrderAdmin = useCallback(async (orderId: string) => {
    const path = `orders/${orderId}`;
    try {
      await deleteDoc(doc(db, 'orders', orderId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }, []);

  const handleSaveCourierAdmin = useCallback(async (input: AdminCourierInput) => {
    const courierId = input.id || generateId('courier');
    const path = `couriers/${courierId}`;
    const requiredPrefix = getCaptainCodePrefix(input.vehicleType);
    const otherCouriers = couriersWithLiveRatings.filter((c) => c.id !== courierId);
    const otherCodes = new Set(
      otherCouriers.map((c) => getEffectiveCaptainCode(c))
    );
    const requestedCode = input.captainCode
      ? normalizeCaptainCode(input.captainCode)
      : '';
    let resolvedCaptainCode: string;
    if (
      requestedCode &&
      isValidCaptainCode(requestedCode) &&
      requestedCode.startsWith(requiredPrefix) &&
      !otherCodes.has(requestedCode)
    ) {
      resolvedCaptainCode = requestedCode;
    } else if (requestedCode && otherCodes.has(requestedCode)) {
      throw new Error(
        `معرف الكابتن ${requestedCode} مستخدم بالفعل لكابتن آخر. يرجى اختيار أو توليد معرف مختلف.`
      );
    } else {
      resolvedCaptainCode = generateUniqueCaptainCode(
        input.vehicleType,
        otherCodes
      );
    }
    try {
      const batch = writeBatch(db);
      const isSuspended = Boolean(input.isSuspended);
      batch.set(doc(db, 'couriers', courierId), {
        id: courierId,
        captainCode: resolvedCaptainCode,
        name: input.name.slice(0, VALIDATION_LIMITS.customerNameMax),
        vehicleType: input.vehicleType,
        vehicleLabel: input.vehicleLabel.slice(0, 60),
        cityArea: input.cityArea.slice(0, 80),
        avatarUrl: (input.avatarUrl ?? '').slice(0, 300),
        completedDeliveries: input.completedDeliveries ?? 0,
        baseRating: input.baseRating ?? 5,
        baseReviews: input.baseReviews ?? 0,
        currentLat: input.currentLat ?? NOUAKCHOTT_CENTER.lat,
        currentLng: input.currentLng ?? NOUAKCHOTT_CENTER.lng,
        isAvailable: isSuspended ? false : input.isAvailable,
        isPublic: input.isPublic,
        specialty: input.specialty.slice(0, 200),
        isSuspended,
        suspensionReason: isSuspended
          ? (input.suspensionReason ?? '').trim().slice(0, VALIDATION_LIMITS.suspensionReasonMax)
          : '',
        updatedAt: serverTimestamp(),
      });

      if (
        input.phone &&
        input.plateNumber &&
        input.vehicleModel &&
        input.nationalId
      ) {
        batch.set(doc(db, 'courierPrivate', courierId), {
          courierId,
          phone: input.phone.slice(0, VALIDATION_LIMITS.courierPhoneMax),
          plateNumber: input.plateNumber.slice(
            0,
            VALIDATION_LIMITS.plateNumberMax
          ),
          vehicleModel: input.vehicleModel.slice(
            0,
            VALIDATION_LIMITS.vehicleModelMax
          ),
          nationalId: input.nationalId.slice(
            0,
            VALIDATION_LIMITS.nationalIdMax
          ),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }, [couriersWithLiveRatings]);

  const handleDeleteCourierAdmin = useCallback(
    async (courierId: string) => {
      const path = `couriers/${courierId}`;
      try {
        const batch = writeBatch(db);
        if (BASELINE_COURIER_IDS.has(courierId)) {
          const base = COURIERS.find((c) => c.id === courierId);
          if (base) {
            batch.set(doc(db, 'couriers', courierId), {
              id: base.id,
              name: base.name,
              vehicleType: base.vehicleType,
              vehicleLabel: base.vehicleLabel,
              cityArea: base.cityArea,
              avatarUrl: base.avatarUrl,
              completedDeliveries: base.completedDeliveries,
              baseRating: base.baseRating,
              baseReviews: base.baseReviews,
              currentLat: base.currentLat,
              currentLng: base.currentLng,
              isAvailable: false,
              isPublic: false,
              specialty: base.specialty,
              updatedAt: serverTimestamp(),
            });
          }
        } else {
          batch.delete(doc(db, 'couriers', courierId));
        }
        batch.delete(doc(db, 'courierPrivate', courierId));
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    []
  );

  const handleToggleSuspendCourierAdmin = useCallback(
    async (courier: Courier, suspend: boolean, reason?: string) => {
      const path = `couriers/${courier.id}`;
      const cleanReason = suspend
        ? (reason?.trim() || 'تعليق إداري مؤقت').slice(
            0,
            VALIDATION_LIMITS.suspensionReasonMax
          )
        : '';
      const requiredPrefix = getCaptainCodePrefix(courier.vehicleType);
      const effectiveCode = getEffectiveCaptainCode(courier);
      const preservedCode = effectiveCode.startsWith(requiredPrefix)
        ? effectiveCode
        : generateUniqueCaptainCode(
            courier.vehicleType,
            couriersWithLiveRatings
              .filter((c) => c.id !== courier.id)
              .map((c) => getEffectiveCaptainCode(c))
          );
      try {
        await setDoc(doc(db, 'couriers', courier.id), {
          id: courier.id,
          captainCode: preservedCode,
          name: courier.name.slice(0, VALIDATION_LIMITS.customerNameMax),
          vehicleType: courier.vehicleType,
          vehicleLabel: courier.vehicleLabel.slice(0, 60),
          cityArea: courier.cityArea.slice(0, 80),
          avatarUrl: (courier.avatarUrl ?? '').slice(0, 300),
          completedDeliveries: courier.completedDeliveries ?? 0,
          baseRating: courier.baseRating ?? 5,
          baseReviews: courier.baseReviews ?? 0,
          currentLat: courier.currentLat ?? NOUAKCHOTT_CENTER.lat,
          currentLng: courier.currentLng ?? NOUAKCHOTT_CENTER.lng,
          isAvailable: suspend ? false : courier.isAvailable,
          isPublic: courier.isPublic,
          specialty: (courier.specialty ?? 'توصيل الطرود داخل مقاطعات نواكشوط').slice(0, 200),
          isSuspended: suspend,
          suspensionReason: cleanReason,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [couriersWithLiveRatings]
  );

  const handleToggleReviewVisibilityAdmin = useCallback(
    async (reviewId: string, isPublic: boolean) => {
      const path = `reviews/${reviewId}`;
      try {
        await updateDoc(doc(db, 'reviews', reviewId), {
          isPublic,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    []
  );

  // Commercial Store Mutations (Admin-only)
  const handleSaveStoreAdmin = useCallback(
    async (input: AdminStoreInput) => {
      if (!user) return;
      const storeId = input.id || generateId('store');
      const path = `stores/${storeId}`;
      try {
        if (input.id) {
          await updateDoc(doc(db, 'stores', storeId), {
            storeName: input.storeName.slice(0, VALIDATION_LIMITS.storeNameMax),
            ownerName: input.ownerName.slice(0, VALIDATION_LIMITS.ownerNameMax),
            phone: input.phone.slice(0, VALIDATION_LIMITS.storePhoneMax),
            locationAddress: input.locationAddress.slice(0, VALIDATION_LIMITS.addressMax),
            lat: input.lat,
            lng: input.lng,
            status: input.status,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'stores', storeId), {
            id: storeId,
            userId: user.uid,
            storeName: input.storeName.slice(0, VALIDATION_LIMITS.storeNameMax),
            ownerName: input.ownerName.slice(0, VALIDATION_LIMITS.ownerNameMax),
            phone: input.phone.slice(0, VALIDATION_LIMITS.storePhoneMax),
            locationAddress: input.locationAddress.slice(0, VALIDATION_LIMITS.addressMax),
            lat: input.lat,
            lng: input.lng,
            status: input.status,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [user]
  );

  const handleDeleteStoreAdmin = useCallback(async (storeId: string) => {
    const path = `stores/${storeId}`;
    try {
      await deleteDoc(doc(db, 'stores', storeId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }, []);

  const handleLoadRegisteredUsersAdmin = useCallback(async (): Promise<
    RegisteredUserProfile[]
  > => {
    if (!isAdmin || !user?.uid) return [];
    const path = 'users';
    try {
      const snap = await getDocs(query(collection(db, 'users'), limit(500)));
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          uid: String(data.uid ?? d.id),
          displayName: String(data.displayName ?? ''),
          email: String(data.email ?? ''),
          phone: data.phone ? String(data.phone) : undefined,
          defaultAddress: data.defaultAddress
            ? String(data.defaultAddress)
            : undefined,
          createdAtMs: timestampToMs(data.createdAt),
          updatedAtMs: timestampToMs(data.updatedAt),
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
      return [];
    }
  }, [isAdmin, user?.uid]);

  // Super Admin Team / Staff Mutations
  const handleSaveStaffMemberAdmin = useCallback(
    async (input: SaveStaffInput) => {
      if (!user || !isAdmin) return;
      const emailId = input.email.trim().toLowerCase();
      const path = `staff/${emailId}`;
      try {
        if (input.isEditing) {
          await updateDoc(doc(db, 'staff', emailId), {
            displayName: input.displayName.slice(0, VALIDATION_LIMITS.staffNameMax),
            roleLabel: input.roleLabel.slice(0, VALIDATION_LIMITS.staffRoleMax),
            isActive: input.isActive,
            permissions: input.permissions,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'staff', emailId), {
            email: emailId,
            displayName: input.displayName.slice(0, VALIDATION_LIMITS.staffNameMax),
            roleLabel: input.roleLabel.slice(0, VALIDATION_LIMITS.staffRoleMax),
            isActive: input.isActive,
            permissions: input.permissions,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [user, isAdmin]
  );

  const handleToggleStaffActiveAdmin = useCallback(
    async (member: StaffMember, nextActive: boolean) => {
      if (!isAdmin) return;
      const path = `staff/${member.email}`;
      try {
        await updateDoc(doc(db, 'staff', member.email), {
          isActive: nextActive,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [isAdmin]
  );

  const handleDeleteStaffMemberAdmin = useCallback(
    async (emailId: string) => {
      if (!isAdmin) return;
      const cleanEmail = emailId.trim().toLowerCase();
      const path = `staff/${cleanEmail}`;
      try {
        await deleteDoc(doc(db, 'staff', cleanEmail));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [isAdmin]
  );

  // Admin Pricing Config & Promo Codes Management
  const handleSavePricingConfigAdmin = useCallback(
    async (next: Omit<PricingConfig, 'updatedAtMs'>) => {
      if (!isAdmin) return;
      const path = 'appConfig/pricing';
      try {
        await setDoc(doc(db, 'appConfig', 'pricing'), {
          id: 'pricing',
          pricePerKm: next.pricePerKm,
          minFare: next.minFare,
          includedKm: next.includedKm,
          surgeMultiplier: next.surgeMultiplier,
          surgeEnabled: next.surgeEnabled,
          serviceBaseFees: {
            express: next.serviceBaseFees.express,
            documents: next.serviceBaseFees.documents,
            errands: next.serviceBaseFees.errands,
            cold: next.serviceBaseFees.cold,
          },
          vehicleMultipliers: {
            motorcycle: next.vehicleMultipliers.motorcycle,
            sedan: next.vehicleMultipliers.sedan,
            van: next.vehicleMultipliers.van,
          },
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [isAdmin]
  );

  const handleSavePromoCodeAdmin = useCallback(
    async (input: SavePromoCodeInput) => {
      if (!isAdmin || !user) return;
      const cleanCode = input.code.trim().toUpperCase();
      const path = `promoCodes/${cleanCode}`;
      try {
        if (input.isEditing) {
          await updateDoc(doc(db, 'promoCodes', cleanCode), {
            title: input.title.slice(0, VALIDATION_LIMITS.promoTitleMax),
            discountType: input.discountType,
            discountValue: input.discountValue,
            minOrderAmount: input.minOrderAmount,
            maxDiscountAmount: input.maxDiscountAmount,
            isActive: input.isActive,
            expiresAtMs: input.expiresAtMs,
            usageLimit: input.usageLimit,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'promoCodes', cleanCode), {
            code: cleanCode,
            title: input.title.slice(0, VALIDATION_LIMITS.promoTitleMax),
            discountType: input.discountType,
            discountValue: input.discountValue,
            minOrderAmount: input.minOrderAmount,
            maxDiscountAmount: input.maxDiscountAmount,
            isActive: input.isActive,
            expiresAtMs: input.expiresAtMs,
            usageLimit: input.usageLimit,
            usedCount: 0,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(
          error,
          input.isEditing ? OperationType.UPDATE : OperationType.CREATE,
          path
        );
      }
    },
    [isAdmin, user]
  );

  const handleTogglePromoActiveAdmin = useCallback(
    async (promo: PromoCode, isActive: boolean) => {
      if (!isAdmin) return;
      const path = `promoCodes/${promo.code}`;
      try {
        await updateDoc(doc(db, 'promoCodes', promo.code), {
          isActive,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [isAdmin]
  );

  const handleDeletePromoCodeAdmin = useCallback(
    async (code: string) => {
      if (!isAdmin) return;
      const cleanCode = code.trim().toUpperCase();
      const path = `promoCodes/${cleanCode}`;
      try {
        await deleteDoc(doc(db, 'promoCodes', cleanCode));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [isAdmin]
  );

  const handleLookupPromoCode = useCallback(async (rawCode: string): Promise<PromoCode | null> => {
    const cleanCode = rawCode.trim().toUpperCase();
    if (!VALIDATION_LIMITS.promoCodePattern.test(cleanCode)) {
      return null;
    }
    const snap = await getDoc(doc(db, 'promoCodes', cleanCode));
    if (!snap.exists()) return null;
    return mapPromoCodeDoc(snap);
  }, []);

  // Voice Orders CRUD Handlers (customer + admin/staff)
  const handleCreateVoiceOrder = useCallback(
    async (input: CreateVoiceOrderInput) => {
      if (!user) return;
      const voiceOrderId = generateId('vor');
      const path = `voiceOrders/${voiceOrderId}`;
      try {
        const payload: Record<string, unknown> = {
          id: voiceOrderId,
          userId: user.uid,
          customerName: input.customerName.slice(0, VALIDATION_LIMITS.customerNameMax),
          customerPhone: input.customerPhone.slice(0, VALIDATION_LIMITS.customerPhoneMax),
          audioId: input.audioId,
          audioUrl: `/api/voice-orders/audio/${input.audioId}`,
          mimeType: input.mimeType.split(';')[0].trim().toLowerCase() || 'audio/webm',
          durationSec: Math.max(1, Math.min(VALIDATION_LIMITS.voiceDurationMaxSec, Math.round(input.durationSec))),
          transcript: input.transcript.slice(0, VALIDATION_LIMITS.voiceTranscriptMax),
          analysisOk: input.analysisOk,
          pickupAddress: input.pickupAddress.slice(0, VALIDATION_LIMITS.addressMax),
          pickupLat: input.pickupLat,
          pickupLng: input.pickupLng,
          dropoffAddress: input.dropoffAddress.slice(0, VALIDATION_LIMITS.addressMax),
          dropoffLat: input.dropoffLat,
          dropoffLng: input.dropoffLng,
          serviceType: input.serviceType,
          vehicleType: input.vehicleType,
          packageNotes: input.packageNotes.slice(0, VALIDATION_LIMITS.packageNotesMax),
          distanceKm: Math.max(0, Math.min(500, input.distanceKm)),
          estimatedMinutes: Math.max(1, Math.min(600, Math.round(input.estimatedMinutes))),
          estimatedPriceSar: Math.max(0, Math.min(VALIDATION_LIMITS.pricingMaxFareBound, Math.round(input.estimatedPriceSar))),
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (input.analysisError) {
          payload.analysisError = input.analysisError.slice(0, VALIDATION_LIMITS.voiceAnalysisErrorMax);
        }
        await setDoc(doc(db, 'voiceOrders', voiceOrderId), payload);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [user]
  );

  const handleConfirmVoiceOrderCustomer = useCallback(
    async (vo: VoiceOrder) => {
      if (!user) return;
      const effectivePrice = Math.max(10, Math.round(vo.quotedPriceSar ?? vo.estimatedPriceSar));
      const activePool = couriersWithLiveRatings.filter((c) => !c.isSuspended);
      const assigned =
        activePool.find(
          (c) => c.isPublic && c.isAvailable && c.vehicleType === vo.vehicleType
        ) ??
        activePool.find((c) => c.isPublic && c.isAvailable) ??
        activePool[0] ??
        null;

      const orderId = generateId('ord');
      const trackingCode = generateTrackingCode();
      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'orders', orderId), {
          id: orderId,
          trackingCode,
          userId: user.uid,
          customerName: vo.customerName.slice(0, VALIDATION_LIMITS.customerNameMax),
          customerPhone: vo.customerPhone.slice(0, VALIDATION_LIMITS.customerPhoneMax),
          serviceType: vo.serviceType,
          vehicleType: vo.vehicleType,
          pickupAddress: vo.pickupAddress.slice(0, VALIDATION_LIMITS.addressMax),
          pickupLat: vo.pickupLat,
          pickupLng: vo.pickupLng,
          dropoffAddress: vo.dropoffAddress.slice(0, VALIDATION_LIMITS.addressMax),
          dropoffLat: vo.dropoffLat,
          dropoffLng: vo.dropoffLng,
          courierId: assigned?.id ?? 'unassigned',
          courierName: assigned?.name ?? 'بانتظار قبول كابتن',
          packageNotes: (vo.packageNotes || vo.transcript || 'طلب عبر رسالة صوتية').slice(
            0,
            VALIDATION_LIMITS.packageNotesMax
          ),
          paymentMethod: 'cod',
          priceSar: effectivePrice,
          estimatedMinutes: Math.max(1, Math.min(600, Math.round(vo.estimatedMinutes))),
          status: 'pending',
          routeProgress: 0,
          hasReview: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'voiceOrders', vo.id), {
          status: 'converted',
          orderId,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        setSelectedOrderId(orderId);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `voiceOrders/${vo.id}`);
      }
    },
    [user, couriersWithLiveRatings]
  );

  const handleCancelVoiceOrderCustomer = useCallback(
    async (vo: VoiceOrder) => {
      if (!user) return;
      try {
        await updateDoc(doc(db, 'voiceOrders', vo.id), {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `voiceOrders/${vo.id}`);
      }
    },
    [user]
  );

  const handleQuoteVoiceOrderAdmin = useCallback(
    async (vo: VoiceOrder, quotedPriceSar: number, adminNote: string) => {
      const canManage = isAdmin || Boolean(activeStaffPermissions?.manageOrders);
      if (!canManage) return;
      try {
        const updatePayload: Record<string, unknown> = {
          quotedPriceSar: Math.max(10, Math.round(quotedPriceSar)),
          status: 'quoted',
          updatedAt: serverTimestamp(),
        };
        if (adminNote.trim()) {
          updatePayload.adminNote = adminNote.trim().slice(0, VALIDATION_LIMITS.voiceAdminNoteMax);
        }
        await updateDoc(doc(db, 'voiceOrders', vo.id), updatePayload);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `voiceOrders/${vo.id}`);
      }
    },
    [isAdmin, activeStaffPermissions?.manageOrders]
  );

  const handleConvertVoiceOrderAdmin = useCallback(
    async (vo: VoiceOrder, finalPriceSar: number) => {
      const canManage = isAdmin || Boolean(activeStaffPermissions?.manageOrders);
      if (!canManage || !user) return;
      const orderId = generateId('ord');
      const trackingCode = generateTrackingCode();
      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'orders', orderId), {
          id: orderId,
          trackingCode,
          userId: user.uid,
          customerName: vo.customerName.slice(0, VALIDATION_LIMITS.customerNameMax),
          customerPhone: vo.customerPhone.slice(0, VALIDATION_LIMITS.customerPhoneMax),
          serviceType: vo.serviceType,
          vehicleType: vo.vehicleType,
          pickupAddress: vo.pickupAddress.slice(0, VALIDATION_LIMITS.addressMax),
          pickupLat: vo.pickupLat,
          pickupLng: vo.pickupLng,
          dropoffAddress: vo.dropoffAddress.slice(0, VALIDATION_LIMITS.addressMax),
          dropoffLat: vo.dropoffLat,
          dropoffLng: vo.dropoffLng,
          courierId: 'unassigned',
          courierName: 'بانتظار قبول كابتن',
          packageNotes: (vo.packageNotes || vo.transcript || 'طلب محول من رسالة صوتية').slice(
            0,
            VALIDATION_LIMITS.packageNotesMax
          ),
          paymentMethod: 'cod',
          priceSar: Math.max(10, Math.round(finalPriceSar)),
          estimatedMinutes: Math.max(1, Math.min(600, Math.round(vo.estimatedMinutes))),
          status: 'pending',
          routeProgress: 0,
          hasReview: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'voiceOrders', vo.id), {
          quotedPriceSar: Math.max(10, Math.round(finalPriceSar)),
          status: 'converted',
          orderId,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `voiceOrders/${vo.id}`);
      }
    },
    [isAdmin, activeStaffPermissions?.manageOrders, user]
  );

  const handleDeleteVoiceOrderAdmin = useCallback(
    async (voiceOrderId: string) => {
      if (!isAdmin) return;
      try {
        await deleteDoc(doc(db, 'voiceOrders', voiceOrderId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `voiceOrders/${voiceOrderId}`);
      }
    },
    [isAdmin]
  );

  // Personal Captain Account Registration & Operations
  const handleRegisterPersonalCaptain = useCallback(
    async (input: PersonalCaptainRegisterInput): Promise<string> => {
      if (!user) throw new Error('يرجى تسجيل الدخول أولاً.');
      const courierId = generateId('courier');
      const path = `captainAccounts/${user.uid}`;
      const captainCode = generateUniqueCaptainCode(
        input.vehicleType,
        couriersWithLiveRatings.map((c) => getEffectiveCaptainCode(c))
      );
      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'couriers', courierId), {
          id: courierId,
          captainCode,
          name: input.name.slice(0, VALIDATION_LIMITS.customerNameMax),
          vehicleType: input.vehicleType,
          vehicleLabel: input.vehicleLabel.slice(0, 60),
          cityArea: input.cityArea.slice(0, 80),
          avatarUrl: '',
          completedDeliveries: 0,
          baseRating: 5,
          baseReviews: 0,
          currentLat: NOUAKCHOTT_CENTER.lat,
          currentLng: NOUAKCHOTT_CENTER.lng,
          isAvailable: true,
          isPublic: true,
          specialty: input.specialty.slice(0, 200),
          isSuspended: false,
          suspensionReason: '',
          updatedAt: serverTimestamp(),
        });

        batch.set(doc(db, 'courierPrivate', courierId), {
          courierId,
          phone: input.phone.slice(0, VALIDATION_LIMITS.courierPhoneMax),
          plateNumber: input.plateNumber.slice(0, VALIDATION_LIMITS.plateNumberMax),
          vehicleModel: input.vehicleModel.slice(0, VALIDATION_LIMITS.vehicleModelMax),
          nationalId: input.nationalId.slice(0, VALIDATION_LIMITS.nationalIdMax),
          updatedAt: serverTimestamp(),
        });

        batch.set(doc(db, 'captainAccounts', user.uid), {
          uid: user.uid,
          courierId,
          phone: input.phone.slice(0, VALIDATION_LIMITS.courierPhoneMax),
          companyName: 'cargo',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        await batch.commit();
        return courierId;
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
        throw error;
      }
    },
    [couriersWithLiveRatings, user]
  );

  const handleLinkExistingCaptainAccount = useCallback(
    async (courierId: string, phone: string) => {
      if (!user) throw new Error('يرجى تسجيل الدخول أولاً.');
      const path = `captainAccounts/${user.uid}`;
      try {
        if (captainAccount) {
          await updateDoc(doc(db, 'captainAccounts', user.uid), {
            courierId,
            phone: phone.slice(0, VALIDATION_LIMITS.courierPhoneMax),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'captainAccounts', user.uid), {
            uid: user.uid,
            courierId,
            phone: phone.slice(0, VALIDATION_LIMITS.courierPhoneMax),
            companyName: 'cargo',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
        throw error;
      }
    },
    [user, captainAccount]
  );

  const handleCaptainUpdateStatusOrLocation = useCallback(
    async (
      courier: Courier,
      updates: { isAvailable: boolean; currentLat: number; currentLng: number }
    ) => {
      if (courier.isSuspended) {
        throw new Error('الحساب معلق، يرجى التواصل مع الإدارة.');
      }
      const path = `couriers/${courier.id}`;
      try {
        const isInFirestore = firestoreCouriers.some((c) => c.id === courier.id);
        if (isAdmin && !isInFirestore) {
          await handleSaveCourierAdmin({
            id: courier.id,
            captainCode: getEffectiveCaptainCode(courier),
            name: courier.name,
            vehicleType: courier.vehicleType,
            vehicleLabel: courier.vehicleLabel,
            cityArea: courier.cityArea,
            specialty: courier.specialty,
            isAvailable: updates.isAvailable,
            isPublic: courier.isPublic,
            avatarUrl: courier.avatarUrl,
            completedDeliveries: courier.completedDeliveries,
            baseRating: courier.baseRating,
            baseReviews: courier.baseReviews,
            currentLat: updates.currentLat,
            currentLng: updates.currentLng,
          });
        } else {
          await updateDoc(doc(db, 'couriers', courier.id), {
            isAvailable: updates.isAvailable,
            currentLat: updates.currentLat,
            currentLng: updates.currentLng,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [firestoreCouriers, handleSaveCourierAdmin, isAdmin]
  );

  const handleCaptainLogout = useCallback(async () => {
    const token = captainSession?.token;
    setCaptainSession(null);
    if (token) {
      await fetch('/api/captain/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
  }, [captainSession?.token]);

  const handleAcceptIncomingOrder = useCallback(
    async (order: DeliveryOrder, courier: Courier) => {
      if (courier.isSuspended) {
        throw new Error('الحساب معلق، يرجى التواصل مع الإدارة.');
      }
      const path = `orders/${order.id}`;
      try {
        await updateDoc(doc(db, 'orders', order.id), {
          status: 'picked_up',
          routeProgress: 30,
          courierId: courier.id,
          courierName: courier.name.slice(0, VALIDATION_LIMITS.customerNameMax),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    []
  );

  const handleRejectIncomingOrder = useCallback(
    async (order: DeliveryOrder, courier: Courier) => {
      const path = `orders/${order.id}`;
      const nextRejected = Array.from(
        new Set([...(order.rejectedCourierIds ?? []), courier.id])
      ).slice(0, 10);
      const isCurrentlyAssignedToMe = order.courierId === courier.id;
      try {
        await updateDoc(doc(db, 'orders', order.id), {
          courierId: isCurrentlyAssignedToMe ? 'unassigned' : order.courierId,
          courierName: isCurrentlyAssignedToMe ? 'متاح لكابتن آخر' : order.courierName,
          rejectedCourierIds: nextRejected,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    []
  );

  useEffect(() => {
    const syncViewFromUrl = () => {
      setViewMode(resolveViewModeFromLocation());
    };
    window.addEventListener('hashchange', syncViewFromUrl);
    window.addEventListener('popstate', syncViewFromUrl);
    return () => {
      window.removeEventListener('hashchange', syncViewFromUrl);
      window.removeEventListener('popstate', syncViewFromUrl);
    };
  }, []);

  const scrollToSection = (id: string) => {
    setViewMode('customer');
    const cleanPath = window.location.pathname.toLowerCase().replace(/\/+$/, '');
    if (cleanPath === '/admin' || cleanPath === '/captain') {
      window.history.replaceState(null, '', `/#${id}`);
    } else if (
      window.location.hash === '#admin' ||
      window.location.hash === '#captain' ||
      window.location.search.includes('view=')
    ) {
      window.history.replaceState(null, '', `/#${id}`);
    }
    window.requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
    });
  };

  const openCaptainView = () => {
    setViewMode('captain');
    if (window.location.hash !== '#captain') {
      window.history.replaceState(null, '', '#captain');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openAdminView = () => {
    setViewMode('admin');
    if (window.location.hash !== '#admin') {
      window.history.replaceState(null, '', '#admin');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div dir="rtl" className="min-h-[100dvh] overflow-x-clip flex flex-col bg-slate-50 text-slate-900">
      {/* Demo Key Quota Exhaustion Banner (Google Maps Platform Case A) */}
      {quotaExceeded && (
        <div
          dir="ltr"
          className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm"
        >
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200 pt-[env(safe-area-inset-top)]">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2.5 sm:gap-6">
          {/* Zone 1: Side Menu Button + Brand Wordmark */}
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0 min-w-0">
            <button
              type="button"
              onClick={() => setIsMainDrawerOpen(true)}
              aria-label="فتح القائمة الجانبية"
              className="min-h-[42px] min-w-[42px] px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">القائمة</span>
            </button>
            <a
              href="#booking"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('booking');
              }}
              className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 font-display whitespace-nowrap shrink-0"
            >
              مرسال
            </a>
          </div>

          {/* Zone 2: Desktop/Tablet Single-line Nav Links (hidden on phones; accessible via side drawer) */}
          <nav className="hidden md:flex items-center gap-4 lg:gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => {
                setCustomerSection('order');
                scrollToSection('booking');
              }}
              className={`hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'customer' && customerSection === 'order'
                  ? 'text-teal-700 font-semibold underline'
                  : ''
              }`}
            >
              طلب توصيل
            </button>
            <button
              type="button"
              onClick={() => {
                setCustomerSection('tracking');
                scrollToSection('booking');
              }}
              className={`hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'customer' && customerSection === 'tracking'
                  ? 'text-teal-700 font-semibold underline'
                  : ''
              }`}
            >
              متابعة المشاوير
            </button>
            <button
              type="button"
              onClick={openCaptainView}
              className={`hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'captain' ? 'text-teal-700 font-semibold underline' : ''
              }`}
            >
              واجهة الكابتن
            </button>
            <button
              type="button"
              onClick={openAdminView}
              className={`hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'admin' ? 'text-teal-700 font-semibold underline' : ''
              }`}
            >
              لوحة الإدارة
            </button>
          </nav>

          {/* Zone 3: Install PWA + Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
            {user ? (
              <button
                type="button"
                disabled={authBusy}
                onClick={handleSignOut}
                className="min-h-[40px] inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="max-w-[96px] sm:max-w-[120px] truncate">
                  {user.displayName || 'حسابي'}
                </span>
                <LogOut className="w-3.5 h-3.5 text-slate-600 shrink-0" />
              </button>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={handleSignIn}
                className="min-h-[40px] inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" />
                <span>تسجيل الدخول</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Global Slide-Over Side Menu Drawer */}
      {isMainDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-start"
          dir="rtl"
          role="dialog"
          aria-modal="true"
          aria-label="القائمة الجانبية للتطبيق"
        >
          <div
            onClick={() => setIsMainDrawerOpen(false)}
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-[1px]"
          />
          <aside className="relative z-10 w-[min(88vw,20rem)] bg-white h-[100dvh] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-2xl flex flex-col overflow-hidden">
            <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-teal-400">شركة cargo</p>
                <h2 className="text-base font-bold">القائمة الجانبية</h2>
              </div>
              <button
                type="button"
                onClick={() => setIsMainDrawerOpen(false)}
                aria-label="إغلاق القائمة الجانبية"
                className="min-h-[40px] min-w-[40px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto p-4 space-y-2" aria-label="التنقل الرئيسي">
              {[
                {
                  label: 'طلب توصيل جديد',
                  active: viewMode === 'customer' && customerSection === 'order',
                  onClick: () => {
                    setIsMainDrawerOpen(false);
                    setCustomerSection('order');
                    scrollToSection('booking');
                  },
                },
                {
                  label: 'متابعة المشاوير والطلبات',
                  active: viewMode === 'customer' && customerSection === 'tracking',
                  badge: orders.filter(
                    (o) => o.status !== 'delivered' && o.status !== 'cancelled'
                  ).length,
                  onClick: () => {
                    setIsMainDrawerOpen(false);
                    setCustomerSection('tracking');
                    scrollToSection('booking');
                  },
                },
                {
                  label: 'الطلب الصوتي (فوكال)',
                  active: viewMode === 'customer' && customerSection === 'voice',
                  onClick: () => {
                    setIsMainDrawerOpen(false);
                    setCustomerSection('voice');
                    scrollToSection('booking');
                  },
                },
                {
                  label: 'واجهة الكابتن والمندوب',
                  active: viewMode === 'captain',
                  onClick: () => {
                    setIsMainDrawerOpen(false);
                    openCaptainView();
                  },
                },
                {
                  label: 'لوحة الإدارة والعمليات',
                  active: viewMode === 'admin',
                  onClick: () => {
                    setIsMainDrawerOpen(false);
                    openAdminView();
                  },
                },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.onClick}
                  className={`w-full min-h-[48px] px-4 py-3 rounded-xl border text-sm font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    item.active
                      ? 'border-teal-700 bg-teal-50 text-teal-900'
                      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-800'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="truncate">{item.label}</span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-teal-700 text-white text-[11px] font-mono font-bold tabular-nums">
                        {item.badge}
                      </span>
                    )}
                  </span>
                  <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              ))}
            </nav>

            <div className="p-4 border-t border-slate-200 bg-slate-50">
              {user ? (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => {
                    setIsMainDrawerOpen(false);
                    void handleSignOut();
                  }}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>تسجيل الخروج ({user.displayName || 'حسابي'})</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => {
                    setIsMainDrawerOpen(false);
                    void handleSignIn();
                  }}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>تسجيل الدخول بحساب جوجل</span>
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      <main className="flex-1">
        {viewMode === 'admin' ? (
          <AdminDashboard
            user={user}
            isAdmin={isAdmin}
            isCheckingAdmin={isCheckingAdmin || isCheckingStaff}
            staffProfile={staffProfile}
            staffMembers={adminStaffMembers}
            isLoadingStaff={isLoadingAdminStaff}
            orders={adminOrders}
            couriers={couriersWithLiveRatings}
            courierPrivateMap={courierPrivateMap}
            walletsMap={adminWalletsMap}
            walletTransactions={adminWalletTransactions}
            commissionRatePercent={commissionRatePercent}
            pricingConfig={pricingConfig}
            promoCodes={adminPromoCodes}
            isLoadingPromos={isLoadingAdminPromos}
            stores={adminStores}
            reviews={adminReviews}
            isLoadingOrders={isLoadingAdminOrders}
            isLoadingStores={isLoadingAdminStores}
            isLoadingReviews={isLoadingAdminReviews}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onExitAdmin={() => scrollToSection('booking')}
            onCreateOrderAdmin={handleCreateOrder}
            onUpdateOrderAdmin={handleUpdateOrderAdmin}
            onDeleteOrderAdmin={handleDeleteOrderAdmin}
            onSaveCourierAdmin={handleSaveCourierAdmin}
            onToggleSuspendCourierAdmin={handleToggleSuspendCourierAdmin}
            onDeleteCourierAdmin={handleDeleteCourierAdmin}
            onUpdateCommissionRateAdmin={handleUpdateCommissionRateAdmin}
            onSavePricingConfigAdmin={handleSavePricingConfigAdmin}
            onSavePromoCodeAdmin={handleSavePromoCodeAdmin}
            onTogglePromoActiveAdmin={handleTogglePromoActiveAdmin}
            onDeletePromoCodeAdmin={handleDeletePromoCodeAdmin}
            onWalletOperationAdmin={handleWalletOperationAdmin}
            onSaveStoreAdmin={handleSaveStoreAdmin}
            onDeleteStoreAdmin={handleDeleteStoreAdmin}
            onLoadRegisteredUsersAdmin={handleLoadRegisteredUsersAdmin}
            onToggleReviewVisibilityAdmin={handleToggleReviewVisibilityAdmin}
            onDeleteReviewAdmin={handleDeleteReview}
            onSaveStaffMemberAdmin={handleSaveStaffMemberAdmin}
            onToggleStaffActiveAdmin={handleToggleStaffActiveAdmin}
            onDeleteStaffMemberAdmin={handleDeleteStaffMemberAdmin}
            voiceOrders={adminVoiceOrders}
            isLoadingVoiceOrders={isLoadingAdminVoiceOrders}
            onQuoteVoiceOrderAdmin={handleQuoteVoiceOrderAdmin}
            onConvertVoiceOrderAdmin={handleConvertVoiceOrderAdmin}
            onDeleteVoiceOrderAdmin={handleDeleteVoiceOrderAdmin}
          />
        ) : viewMode === 'captain' ? (
          <CaptainDashboard
            user={user}
            isAdmin={isAdmin}
            captainAccount={captainAccount}
            isLoadingCaptainAccount={isLoadingCaptainAccount}
            activeCourier={activeCaptainCourier}
            activeCourierPrivate={
              ownCaptainPrivate ??
              (activeCaptainCourier
                ? courierPrivateMap[activeCaptainCourier.id]
                : undefined)
            }
            courierPrivateMap={courierPrivateMap}
            wallet={ownCaptainWallet}
            walletTransactions={captainWalletTransactions}
            commissionRatePercent={commissionRatePercent}
            orders={
              isAdmin && captainAccount
                ? adminOrders.filter(
                    (o) =>
                      o.courierId === captainAccount.courierId ||
                      o.status === 'pending'
                  )
                : mergedCaptainOrders
            }
            reviews={reviews}
            isLoadingOrders={isAdmin ? isLoadingAdminOrders : isLoadingCaptainOrders}
            captainSession={captainSession}
            onSetCaptainSession={setCaptainSession}
            onCaptainLogout={handleCaptainLogout}
            onSignIn={handleSignIn}
            onExitCaptain={() => scrollToSection('booking')}
            onAdvanceOrder={handleAdvanceOrderStatus}
            onAcceptIncomingOrder={handleAcceptIncomingOrder}
            onRejectIncomingOrder={handleRejectIncomingOrder}
            onUpdateStatusOrLocation={handleCaptainUpdateStatusOrLocation}
            onRegisterPersonalCaptain={handleRegisterPersonalCaptain}
            onLinkExistingCaptainAccount={handleLinkExistingCaptainAccount}
          />
        ) : (
          <>
            {customerSection === 'order' ? (
              <BookingSection
                user={user}
                couriers={couriersWithLiveRatings.filter((c) => !c.isSuspended)}
                pricingConfig={pricingConfig}
                onLookupPromoCode={handleLookupPromoCode}
                onCreateOrder={handleCreateOrder}
                onSignIn={handleSignIn}
                onJumpToTracking={() => {
                  setCustomerSection('tracking');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onOpenCaptain={openCaptainView}
                isSubmitting={isCreatingOrder}
              />
            ) : customerSection === 'tracking' ? (
              <div className="bg-slate-50 min-h-[calc(100dvh-4rem)]">
                <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
                  <button
                    type="button"
                    onClick={() => {
                      setCustomerSection('order');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 hover:text-teal-900 cursor-pointer"
                  >
                    <ArrowRight className="w-4 h-4" />
                    <span>العودة لطلب توصيل جديد</span>
                  </button>
                </div>
                <TrackingSection
                  user={user}
                  orders={orders}
                  selectedOrderId={selectedOrderId}
                  onSelectOrderId={setSelectedOrderId}
                  onAdvanceOrderStatus={handleAdvanceOrderStatus}
                  onCancelOrder={handleCancelOrder}
                  onOpenReviewForOrder={(order) => {
                    setPostTripReviewOrderId(order.id);
                  }}
                  onSignIn={handleSignIn}
                  isLoadingOrders={isLoadingOrders}
                />
              </div>
            ) : (
              <div className="bg-slate-50 min-h-[calc(100dvh-4rem)] py-6 sm:py-10">
                <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
                  <button
                    type="button"
                    onClick={() => {
                      setCustomerSection('order');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 hover:text-teal-900 cursor-pointer"
                  >
                    <ArrowRight className="w-4 h-4" />
                    <span>العودة لطلب توصيل جديد</span>
                  </button>
                  <VoiceOrderCard
                    user={user}
                    pricingConfig={pricingConfig}
                    defaultPhone="22123456"
                    fallbackPickup={{
                      name: 'موقعي الحالي',
                      lat: NOUAKCHOTT_CENTER.lat,
                      lng: NOUAKCHOTT_CENTER.lng,
                    }}
                    fallbackDropoff={{
                      name: 'نواكشوط — نقطة التسليم',
                      lat: NOUAKCHOTT_CENTER.lat + 0.018,
                      lng: NOUAKCHOTT_CENTER.lng - 0.015,
                    }}
                    voiceOrders={customerVoiceOrders}
                    onSignIn={handleSignIn}
                    onCreateVoiceOrder={handleCreateVoiceOrder}
                    onConfirmVoiceOrder={handleConfirmVoiceOrderCustomer}
                    onCancelVoiceOrder={handleCancelVoiceOrderCustomer}
                    onJumpToTracking={() => {
                      setCustomerSection('tracking');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  />
                </div>
              </div>
            )}

            <PostTripReviewModal
              order={activePostTripOrder}
              user={user}
              onClose={() => {
                if (activePostTripOrder) {
                  dismissedPostTripOrderIdsRef.current.add(activePostTripOrder.id);
                }
                setPostTripReviewOrderId(null);
              }}
              onSubmitReview={handleCreateReview}
            />
          </>
        )}
      </main>

      <footer className="bg-white border-t border-slate-200 py-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <p className="font-medium text-slate-700">
            مرسال لخدمات التوصيل السريع · جميع الحقوق محفوظة ٢٠٢٦
          </p>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => {
                setCustomerSection('order');
                scrollToSection('booking');
              }}
              className="hover:text-slate-900 cursor-pointer"
            >
              طلب توصيل
            </button>
            <button
              type="button"
              onClick={() => {
                setCustomerSection('tracking');
                scrollToSection('booking');
              }}
              className="hover:text-slate-900 cursor-pointer"
            >
              متابعة المشاوير
            </button>
            <button
              type="button"
              onClick={openCaptainView}
              className="font-semibold text-slate-800 hover:text-teal-700 cursor-pointer"
            >
              واجهة الكابتن
            </button>
            <button
              type="button"
              onClick={openAdminView}
              className="font-semibold text-teal-700 hover:text-teal-900 cursor-pointer"
            >
              لوحة الإدارة
            </button>
          </div>
        </div>
      </footer>
      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  return (
    <ErrorBoundary>
      <APIProvider
        apiKey={mapsApiKey}
        libraries={['routes', 'marker', 'places']}
        language="ar"
        region="MR"
      >
        <AppContent />
      </APIProvider>
    </ErrorBoundary>
  );
}
