import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BadgePercent,
  Ban,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Compass,
  Copy,
  Eye,
  EyeOff,
  FileDown,
  Hash,
  LayoutDashboard,
  LogOut,
  MapPin,
  MessageSquareText,
  Mic,
  Navigation,
  Package,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Trash2,
  Truck,
  UserCog,
  Wallet,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  CURRENCY_LABEL,
  NOUAKCHOTT_CENTER,
  ORDER_STATUS_META,
  SERVICE_OPTIONS,
  STORE_STATUS_META,
  VEHICLE_OPTIONS,
  calculateDeliveryQuote,
} from '../data/catalog';
import type {
  CaptainWallet,
  CommercialStore,
  Courier,
  CourierPrivateDetails,
  DeliveryOrder,
  DeliveryReview,
  OrderStatus,
  PaymentMethod,
  PricingConfig,
  PromoCode,
  RegisteredUserProfile,
  ServiceType,
  StaffMember,
  StoreStatus,
  VehicleType,
  VoiceOrder,
  WalletTransaction,
} from '../types';
import { VALIDATION_LIMITS } from '../types';
import { useNouakchottPlaces } from '../hooks/useNouakchottPlaces';
import {
  buildPotentialTrips,
  type PotentialTripCandidate,
} from '../utils/potentialTrips';
import {
  buildCaptainCodeMap,
  findCourierByCaptainCode,
  generateUniqueCaptainCode,
  getCaptainCodePrefix,
  isValidCaptainCode,
  normalizeCaptainCode,
} from '../utils/captainCode';
import { AdminOperationsMap } from './AdminOperationsMap';
import type { CreateOrderInput } from './BookingSection';
import { LiveDeliveryMap } from './LiveDeliveryMap';
import { NouakchottPlaceInput } from './NouakchottPlaceInput';
import { RegisteredPeopleExportModal } from './RegisteredPeopleExportModal';
import { ResilientImage } from './ResilientImage';
import {
  PricingOffersTab,
  type SavePromoCodeInput,
} from './PricingOffersTab';
import {
  StaffManagementTab,
  type SaveStaffInput,
} from './StaffManagementTab';
import { AdminVoiceOrdersTab } from './AdminVoiceOrdersTab';

export type AdminTab =
  | 'overview'
  | 'potential'
  | 'voice'
  | 'orders'
  | 'couriers'
  | 'stores'
  | 'reviews'
  | 'pricing'
  | 'staff';

export interface AdminCourierInput {
  id?: string;
  captainCode?: string;
  name: string;
  vehicleType: VehicleType;
  vehicleLabel: string;
  cityArea: string;
  specialty: string;
  isAvailable: boolean;
  isPublic: boolean;
  phone?: string;
  plateNumber?: string;
  vehicleModel?: string;
  nationalId?: string;
  avatarUrl?: string;
  completedDeliveries?: number;
  baseRating?: number;
  baseReviews?: number;
  currentLat?: number;
  currentLng?: number;
  isSuspended?: boolean;
  suspensionReason?: string;
}

export interface AdminStoreInput {
  id?: string;
  storeName: string;
  ownerName: string;
  phone: string;
  locationAddress: string;
  lat: number;
  lng: number;
  status: StoreStatus;
}

interface AdminDashboardProps {
  user: User | null;
  isAdmin: boolean;
  isCheckingAdmin: boolean;
  staffProfile: StaffMember | null;
  staffMembers: StaffMember[];
  isLoadingStaff: boolean;
  orders: DeliveryOrder[];
  couriers: Array<Courier & { liveRating: number; liveReviewCount: number }>;
  courierPrivateMap: Record<string, CourierPrivateDetails>;
  walletsMap: Record<string, CaptainWallet>;
  walletTransactions: WalletTransaction[];
  commissionRatePercent: number;
  pricingConfig: PricingConfig;
  promoCodes: PromoCode[];
  isLoadingPromos: boolean;
  stores: CommercialStore[];
  reviews: DeliveryReview[];
  isLoadingOrders: boolean;
  isLoadingStores: boolean;
  isLoadingReviews: boolean;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onExitAdmin: () => void;
  onCreateOrderAdmin: (input: CreateOrderInput) => Promise<void>;
  onUpdateOrderAdmin: (
    orderId: string,
    updates: {
      status: OrderStatus;
      routeProgress: number;
      courierId: string;
      courierName: string;
    }
  ) => Promise<void>;
  onDeleteOrderAdmin: (orderId: string) => Promise<void>;
  onSaveCourierAdmin: (input: AdminCourierInput) => Promise<void>;
  onToggleSuspendCourierAdmin: (
    courier: Courier,
    suspend: boolean,
    reason?: string
  ) => Promise<void>;
  onDeleteCourierAdmin: (courierId: string) => Promise<void>;
  onUpdateCommissionRateAdmin: (ratePercent: number) => Promise<void>;
  onSavePricingConfigAdmin: (
    next: Omit<PricingConfig, 'updatedAtMs'>
  ) => Promise<void>;
  onSavePromoCodeAdmin: (input: SavePromoCodeInput) => Promise<void>;
  onTogglePromoActiveAdmin: (
    promo: PromoCode,
    isActive: boolean
  ) => Promise<void>;
  onDeletePromoCodeAdmin: (code: string) => Promise<void>;
  onWalletOperationAdmin: (input: {
    courierId: string;
    courierName: string;
    type: 'topup' | 'commission';
    amount: number;
    note: string;
  }) => Promise<void>;
  onSaveStoreAdmin: (input: AdminStoreInput) => Promise<void>;
  onDeleteStoreAdmin: (storeId: string) => Promise<void>;
  onLoadRegisteredUsersAdmin: () => Promise<RegisteredUserProfile[]>;
  onToggleReviewVisibilityAdmin: (
    reviewId: string,
    isPublic: boolean
  ) => Promise<void>;
  onDeleteReviewAdmin: (reviewId: string) => Promise<void>;
  onSaveStaffMemberAdmin: (input: SaveStaffInput) => Promise<void>;
  onToggleStaffActiveAdmin: (
    member: StaffMember,
    isActive: boolean
  ) => Promise<void>;
  onDeleteStaffMemberAdmin: (email: string) => Promise<void>;
  voiceOrders?: VoiceOrder[];
  isLoadingVoiceOrders?: boolean;
  onQuoteVoiceOrderAdmin?: (
    voiceOrder: VoiceOrder,
    quotedPriceSar: number,
    adminNote: string
  ) => Promise<void>;
  onConvertVoiceOrderAdmin?: (
    voiceOrder: VoiceOrder,
    finalPriceSar: number
  ) => Promise<void>;
  onDeleteVoiceOrderAdmin?: (voiceOrderId: string) => Promise<void>;
}

const DEFAULT_PROGRESS_FOR_STATUS: Record<OrderStatus, number> = {
  pending: 0,
  picked_up: 30,
  in_transit: 65,
  delivered: 100,
  cancelled: 0,
};

const ORDER_PIPELINE_STEPPER: Array<{ status: OrderStatus; label: string }> = [
  { status: 'pending', label: 'تأكيد الطلب' },
  { status: 'picked_up', label: 'استلام الشحنة' },
  { status: 'in_transit', label: 'في الطريق' },
  { status: 'delivered', label: 'تم التسليم' },
];

const STATUS_BAR_COLORS: Record<OrderStatus, string> = {
  pending: 'bg-amber-500',
  picked_up: 'bg-sky-600',
  in_transit: 'bg-teal-600',
  delivered: 'bg-emerald-600',
  cancelled: 'bg-slate-400',
};

const STATUS_TEXT_COLORS: Record<OrderStatus, string> = {
  pending: 'text-amber-700',
  picked_up: 'text-sky-700',
  in_transit: 'text-teal-700',
  delivered: 'text-emerald-700',
  cancelled: 'text-slate-500',
};

export function AdminDashboard({
  user,
  isAdmin,
  isCheckingAdmin,
  staffProfile,
  staffMembers,
  isLoadingStaff,
  orders,
  couriers,
  courierPrivateMap,
  walletsMap,
  walletTransactions,
  commissionRatePercent,
  pricingConfig,
  promoCodes,
  isLoadingPromos,
  stores,
  reviews,
  isLoadingOrders,
  isLoadingStores,
  isLoadingReviews,
  onSignIn,
  onSignOut,
  onExitAdmin,
  onCreateOrderAdmin,
  onUpdateOrderAdmin,
  onDeleteOrderAdmin,
  onSaveCourierAdmin,
  onToggleSuspendCourierAdmin,
  onDeleteCourierAdmin,
  onUpdateCommissionRateAdmin,
  onSavePricingConfigAdmin,
  onSavePromoCodeAdmin,
  onTogglePromoActiveAdmin,
  onDeletePromoCodeAdmin,
  onWalletOperationAdmin,
  onSaveStoreAdmin,
  onDeleteStoreAdmin,
  onLoadRegisteredUsersAdmin,
  onToggleReviewVisibilityAdmin,
  onDeleteReviewAdmin,
  onSaveStaffMemberAdmin,
  onToggleStaffActiveAdmin,
  onDeleteStaffMemberAdmin,
  voiceOrders = [],
  isLoadingVoiceOrders = false,
  onQuoteVoiceOrderAdmin,
  onConvertVoiceOrderAdmin,
  onDeleteVoiceOrderAdmin,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const { places: nouakchottPlaces } = useNouakchottPlaces();

  const isActiveStaff = !isAdmin && Boolean(staffProfile?.isActive);
  const canViewOverview = isAdmin || Boolean(isActiveStaff && staffProfile?.permissions.viewOverview);
  const canManageOrders = isAdmin || Boolean(isActiveStaff && staffProfile?.permissions.manageOrders);
  const canViewCouriers = isAdmin || Boolean(isActiveStaff && staffProfile?.permissions.viewCouriers);
  const canManageStores = isAdmin || Boolean(isActiveStaff && staffProfile?.permissions.manageStores);
  const canModerateReviews = isAdmin || Boolean(isActiveStaff && staffProfile?.permissions.moderateReviews);

  const allowedTabs = useMemo<AdminTab[]>(() => {
    const list: AdminTab[] = [];
    if (canViewOverview) list.push('overview');
    if (canManageOrders) {
      list.push('voice');
      list.push('potential');
      list.push('orders');
    }
    if (canViewCouriers) list.push('couriers');
    if (canManageStores) list.push('stores');
    if (canModerateReviews) list.push('reviews');
    if (isAdmin) {
      list.push('pricing');
      list.push('staff');
    }
    return list;
  }, [
    canViewOverview,
    canManageOrders,
    canViewCouriers,
    canManageStores,
    canModerateReviews,
    isAdmin,
  ]);

  useEffect(() => {
    if (allowedTabs.length > 0 && !allowedTabs.includes(activeTab)) {
      setActiveTab(allowedTabs[0]);
    }
  }, [allowedTabs, activeTab]);

  // Orders Management & Admin Order Creation state
  const [showCreateOrderForm, setShowCreateOrderForm] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('22123456');
  const [newServiceType, setNewServiceType] = useState<ServiceType>('express');
  const [newVehicleType, setNewVehicleType] = useState<VehicleType>('motorcycle');
  const [newPickupAddress, setNewPickupAddress] = useState('نواكشوط — تفرغ زينة');
  const [newPickupLat, setNewPickupLat] = useState<number>(NOUAKCHOTT_CENTER.lat);
  const [newPickupLng, setNewPickupLng] = useState<number>(NOUAKCHOTT_CENTER.lng);
  const [newDropoffAddress, setNewDropoffAddress] = useState('نواكشوط — لكصر');
  const [newDropoffLat, setNewDropoffLat] = useState<number>(NOUAKCHOTT_CENTER.lat + 0.018);
  const [newDropoffLng, setNewDropoffLng] = useState<number>(NOUAKCHOTT_CENTER.lng - 0.015);
  const [newCourierId, setNewCourierId] = useState('unassigned');
  const [newPaymentMethod, setNewPaymentMethod] = useState<PaymentMethod>('cod');
  const [newPackageNotes, setNewPackageNotes] = useState('');

  const [orderStatusFilter, setOrderStatusFilter] = useState<
    'all' | OrderStatus
  >('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [draftStatus, setDraftStatus] = useState<OrderStatus | null>(null);
  const [draftCourierId, setDraftCourierId] = useState<string | null>(null);
  const [draftProgress, setDraftProgress] = useState<number | null>(null);
  const [confirmDeleteOrderId, setConfirmDeleteOrderId] = useState<
    string | null
  >(null);

  // Couriers Management state
  const [showCourierForm, setShowCourierForm] = useState(false);
  const [editingCourierId, setEditingCourierId] = useState<string | null>(null);
  const [courierCode, setCourierCode] = useState('');
  const [courierName, setCourierName] = useState('');
  const [courierPhone, setCourierPhone] = useState('');
  const [courierPlateNumber, setCourierPlateNumber] = useState('');
  const [courierVehicleType, setCourierVehicleType] =
    useState<VehicleType>('sedan');
  const [courierVehicleModel, setCourierVehicleModel] = useState('');
  const [courierNationalId, setCourierNationalId] = useState('');
  const [courierCityArea, setCourierCityArea] = useState('تفرغ زينة ولكصر');
  const [courierSpecialty, setCourierSpecialty] = useState(
    'توصيل الطرود والمستندات داخل مقاطعات نواكشوط'
  );
  const [courierAvailable, setCourierAvailable] = useState(true);
  const [confirmDeleteCourierId, setConfirmDeleteCourierId] = useState<
    string | null
  >(null);
  const [quickCodeInput, setQuickCodeInput] = useState('');
  const [copiedCourierId, setCopiedCourierId] = useState<string | null>(null);
  const [expandedCourierId, setExpandedCourierId] = useState<string | null>(null);

  // Reviews Moderation state
  const [reviewVisibilityFilter, setReviewVisibilityFilter] = useState<
    'all' | 'public' | 'hidden'
  >('all');
  const [reviewCourierFilter, setReviewCourierFilter] = useState<string>('all');
  const [confirmDeleteReviewId, setConfirmDeleteReviewId] = useState<
    string | null
  >(null);

  // Commercial Stores Management state
  const [showStoreForm, setShowStoreForm] = useState(false);
  const [editingStoreId, setEditingStoreId] = useState<string | null>(null);
  const [storeName, setStoreName] = useState('');
  const [storePhone, setStorePhone] = useState('');
  const [storeOwnerName, setStoreOwnerName] = useState('');
  const [storeLocationAddress, setStoreLocationAddress] = useState(
    'نواكشوط — تفرغ زينة'
  );
  const [storeLat, setStoreLat] = useState<number>(NOUAKCHOTT_CENTER.lat);
  const [storeLng, setStoreLng] = useState<number>(NOUAKCHOTT_CENTER.lng);
  const [storeStatus, setStoreStatus] = useState<StoreStatus>('active');
  const [storeStatusFilter, setStoreStatusFilter] = useState<
    'all' | StoreStatus
  >('all');
  const [confirmDeleteStoreId, setConfirmDeleteStoreId] = useState<
    string | null
  >(null);

  // Captain Wallets & Commission Controls state
  const [commissionDraft, setCommissionDraft] = useState<string>(
    String(commissionRatePercent)
  );
  const [walletAmountByCourier, setWalletAmountByCourier] = useState<
    Record<string, string>
  >({});
  const [walletNoteByCourier, setWalletNoteByCourier] = useState<
    Record<string, string>
  >({});
  const [walletBusyCourierId, setWalletBusyCourierId] = useState<string | null>(
    null
  );
  const [courierStatusFilter, setCourierStatusFilter] = useState<
    'all' | 'active' | 'suspended'
  >('all');
  const [suspendingCourierId, setSuspendingCourierId] = useState<string | null>(
    null
  );
  const [suspensionReasonDraft, setSuspensionReasonDraft] = useState('');

  // Potential Trips state (المشاوير المحتملة)
  const [potentialTripFilter, setPotentialTripFilter] = useState<
    'all' | 'pending_order' | 'suggested'
  >('all');
  const [selectedPotentialTripId, setSelectedPotentialTripId] = useState<
    string | null
  >(null);
  const [busyPotentialTripId, setBusyPotentialTripId] = useState<string | null>(
    null
  );

  useEffect(() => {
    setCommissionDraft(String(commissionRatePercent));
  }, [commissionRatePercent]);

  // General Admin Mutation feedback
  const [showExportModal, setShowExportModal] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [toastMsg, setToastMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const notify = (type: 'success' | 'error', text: string) => {
    setToastMsg({ type, text });
  };

  // KPIs & Analytical Breakdowns
  const metrics = useMemo(() => {
    const activeOrders = orders.filter(
      (o) =>
        o.status === 'pending' ||
        o.status === 'picked_up' ||
        o.status === 'in_transit'
    );
    const deliveredOrders = orders.filter((o) => o.status === 'delivered');
    const nonCancelled = orders.filter((o) => o.status !== 'cancelled');
    const revenue = nonCancelled.reduce((acc, o) => acc + o.priceSar, 0);
    const avgRating =
      reviews.length > 0
        ? reviews.reduce((acc, r) => acc + r.overallRating, 0) / reviews.length
        : 4.9;
    const avgDelivery =
      reviews.length > 0
        ? reviews.reduce((acc, r) => acc + r.deliveryRating, 0) / reviews.length
        : 4.9;
    const avgCourier =
      reviews.length > 0
        ? reviews.reduce((acc, r) => acc + r.courierRating, 0) / reviews.length
        : 4.9;
    const avgPunctuality =
      reviews.length > 0
        ? reviews.reduce((acc, r) => acc + r.punctualityRating, 0) /
          reviews.length
        : 4.8;
    const completionRate =
      orders.length > 0
        ? Math.round((deliveredOrders.length / orders.length) * 100)
        : 0;

    const statusBreakdown: Array<{
      status: OrderStatus;
      label: string;
      count: number;
      pct: number;
    }> = (
      ['pending', 'picked_up', 'in_transit', 'delivered', 'cancelled'] as const
    ).map((st) => {
      const count = orders.filter((o) => o.status === st).length;
      const pct =
        orders.length > 0 ? Math.round((count / orders.length) * 100) : 0;
      return {
        status: st,
        label: ORDER_STATUS_META[st].label,
        count,
        pct,
      };
    });

    const vehicleBreakdown = VEHICLE_OPTIONS.map((v) => {
      const matching = nonCancelled.filter((o) => o.vehicleType === v.id);
      const rev = matching.reduce((acc, o) => acc + o.priceSar, 0);
      const pct =
        nonCancelled.length > 0
          ? Math.round((matching.length / nonCancelled.length) * 100)
          : 0;
      return {
        id: v.id,
        label: v.label,
        count: matching.length,
        revenue: rev,
        pct,
      };
    });

    return {
      totalOrders: orders.length,
      activeCount: activeOrders.length,
      pendingCount: orders.filter((o) => o.status === 'pending').length,
      deliveredCount: deliveredOrders.length,
      completionRate,
      revenue,
      avgRating,
      avgDelivery,
      avgCourier,
      avgPunctuality,
      publicReviewsCount: reviews.filter((r) => r.isPublic).length,
      hiddenReviewsCount: reviews.filter((r) => !r.isPublic).length,
      statusBreakdown,
      vehicleBreakdown,
    };
  }, [orders, reviews]);

  const captainCodeMap = useMemo(
    () => buildCaptainCodeMap(couriers),
    [couriers]
  );

  const normalizedQuickCode = useMemo(
    () => normalizeCaptainCode(quickCodeInput),
    [quickCodeInput]
  );

  const quickMatchedCourier = useMemo(
    () => findCourierByCaptainCode(couriers, quickCodeInput),
    [couriers, quickCodeInput]
  );

  const quickMatchedActiveOrders = useMemo(() => {
    if (!quickMatchedCourier) return [];
    return orders.filter(
      (o) =>
        o.courierId === quickMatchedCourier.id &&
        o.status !== 'delivered' &&
        o.status !== 'cancelled'
    );
  }, [orders, quickMatchedCourier]);

  const filteredOrders = useMemo(() => {
    return orders.filter((ord) => {
      if (orderStatusFilter !== 'all' && ord.status !== orderStatusFilter) {
        return false;
      }
      if (orderSearch.trim()) {
        const q = orderSearch.trim().toLowerCase();
        const qCode = normalizeCaptainCode(orderSearch);
        const ordCaptainCode = captainCodeMap[ord.courierId] ?? '';
        return (
          ord.trackingCode.toLowerCase().includes(q) ||
          ord.customerName.toLowerCase().includes(q) ||
          ord.customerPhone.toLowerCase().includes(q) ||
          ord.courierName.toLowerCase().includes(q) ||
          (qCode.length > 0 && ordCaptainCode.includes(qCode)) ||
          ord.pickupAddress.toLowerCase().includes(q) ||
          ord.dropoffAddress.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [captainCodeMap, orders, orderStatusFilter, orderSearch]);

  const inspectedOrder = useMemo(() => {
    if (orders.length === 0) return null;
    return (
      orders.find((o) => o.id === selectedOrderId) ??
      filteredOrders[0] ??
      orders[0]
    );
  }, [orders, filteredOrders, selectedOrderId]);

  const filteredReviews = useMemo(() => {
    return reviews.filter((rev) => {
      if (reviewVisibilityFilter === 'public' && !rev.isPublic) return false;
      if (reviewVisibilityFilter === 'hidden' && rev.isPublic) return false;
      if (
        reviewCourierFilter !== 'all' &&
        rev.courierId !== reviewCourierFilter
      ) {
        return false;
      }
      return true;
    });
  }, [reviews, reviewVisibilityFilter, reviewCourierFilter]);

  const selectOrderForInspection = (order: DeliveryOrder) => {
    setSelectedOrderId(order.id);
    setDraftStatus(order.status);
    setDraftCourierId(order.courierId);
    setDraftProgress(order.routeProgress);
    setConfirmDeleteOrderId(null);
  };

  const activeDraftStatus = draftStatus ?? inspectedOrder?.status ?? 'pending';
  const activeDraftCourierId =
    draftCourierId ?? inspectedOrder?.courierId ?? couriers[0]?.id ?? '';
  const activeDraftProgress =
    draftProgress ?? inspectedOrder?.routeProgress ?? 0;

  const handleSaveOrderDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectedOrder) return;
    const targetCourier =
      couriers.find((c) => c.id === activeDraftCourierId) ?? couriers[0];
    if (!targetCourier) return;
    if (targetCourier.isSuspended && activeDraftCourierId !== inspectedOrder.courierId) {
      notify(
        'error',
        `الكابتن ${targetCourier.name} معلق إدارياً حالياً. يرجى اختيار كابتن آخر أو رفع التعليق أولاً.`
      );
      return;
    }

    setBusyAction(true);
    setToastMsg(null);
    try {
      await onUpdateOrderAdmin(inspectedOrder.id, {
        status: activeDraftStatus,
        routeProgress: Math.max(0, Math.min(100, activeDraftProgress)),
        courierId: targetCourier.id,
        courierName: targetCourier.name,
      });
      notify(
        'success',
        `تم تحديث الطلب ${inspectedOrder.trackingCode} وتوجيه المندوب ${targetCourier.name}.`
      );
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'تعذر تحديث بيانات الطلب.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleCopyCaptainCode = (courierId: string, code: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    setCopiedCourierId(courierId);
    notify('success', `تم نسخ معرف الكابتن ${code}.`);
    window.setTimeout(() => {
      setCopiedCourierId((curr) => (curr === courierId ? null : curr));
    }, 1800);
  };

  const handleQuickDispatchByCode = async () => {
    if (!quickMatchedCourier) {
      notify(
        'error',
        'لم يتم العثور على كابتن بهذا المعرف. تأكد من إدخال V أو M متبوعاً بـ 4 أرقام.'
      );
      return;
    }
    if (!inspectedOrder) {
      notify('error', 'يرجى تحديد طلب أولاً لتوجيهه إلى الكابتن.');
      return;
    }
    if (
      quickMatchedCourier.isSuspended &&
      quickMatchedCourier.id !== inspectedOrder.courierId
    ) {
      notify(
        'error',
        `الكابتن ${quickMatchedCourier.name} (${captainCodeMap[quickMatchedCourier.id]}) معلق إدارياً حالياً.`
      );
      return;
    }
    const targetStatus: OrderStatus =
      inspectedOrder.status === 'delivered' ||
      inspectedOrder.status === 'cancelled'
        ? 'pending'
        : inspectedOrder.status;
    const targetProgress =
      inspectedOrder.status === 'delivered' ||
      inspectedOrder.status === 'cancelled'
        ? DEFAULT_PROGRESS_FOR_STATUS.pending
        : inspectedOrder.routeProgress;

    setBusyAction(true);
    setToastMsg(null);
    try {
      await onUpdateOrderAdmin(inspectedOrder.id, {
        status: targetStatus,
        routeProgress: targetProgress,
        courierId: quickMatchedCourier.id,
        courierName: quickMatchedCourier.name,
      });
      setDraftCourierId(quickMatchedCourier.id);
      setDraftStatus(targetStatus);
      setDraftProgress(targetProgress);
      notify(
        'success',
        `تم توجيه الطلب ${inspectedOrder.trackingCode} إلى الكابتن ${quickMatchedCourier.name} (${captainCodeMap[quickMatchedCourier.id]}).`
      );
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'تعذر توجيه المشوار للكابتن.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleQuickFinishByCode = async () => {
    if (!quickMatchedCourier) {
      notify(
        'error',
        'لم يتم العثور على كابتن بهذا المعرف. تأكد من إدخال V أو M متبوعاً بـ 4 أرقام.'
      );
      return;
    }
    const inspectedActive =
      inspectedOrder &&
      inspectedOrder.status !== 'delivered' &&
      inspectedOrder.status !== 'cancelled'
        ? inspectedOrder
        : null;
    const targetOrder =
      (inspectedActive?.courierId === quickMatchedCourier.id
        ? inspectedActive
        : null) ??
      quickMatchedActiveOrders[0] ??
      inspectedActive;

    if (!targetOrder) {
      notify(
        'error',
        `لا يوجد مشوار نشط أو محدد لإنهائه على الكابتن ${quickMatchedCourier.name} (${captainCodeMap[quickMatchedCourier.id]}).`
      );
      return;
    }

    setBusyAction(true);
    setToastMsg(null);
    try {
      await onUpdateOrderAdmin(targetOrder.id, {
        status: 'delivered',
        routeProgress: 100,
        courierId: quickMatchedCourier.id,
        courierName: quickMatchedCourier.name,
      });
      setSelectedOrderId(targetOrder.id);
      setDraftCourierId(quickMatchedCourier.id);
      setDraftStatus('delivered');
      setDraftProgress(100);
      notify(
        'success',
        `تم إنهاء المشوار ${targetOrder.trackingCode} تلقائياً على الكابتن ${quickMatchedCourier.name} (${captainCodeMap[quickMatchedCourier.id]}) واحتساب العمولة في محفظته.`
      );
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'تعذر إنهاء المشوار تلقائياً.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    setBusyAction(true);
    setToastMsg(null);
    try {
      await onDeleteOrderAdmin(orderId);
      setConfirmDeleteOrderId(null);
      if (selectedOrderId === orderId) {
        setSelectedOrderId(null);
      }
      notify('success', 'تم حذف الطلب من السجلات.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر حذف الطلب.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleAdminCreateOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newCustomerName.trim();
    const cleanPhone = newCustomerPhone.trim();
    if (cleanName.length < VALIDATION_LIMITS.customerNameMin) {
      notify('error', 'يرجى إدخال اسم العميل أو المستلم.');
      return;
    }
    if (cleanPhone.length < VALIDATION_LIMITS.customerPhoneMin) {
      notify('error', 'يرجى إدخال رقم هاتف صحيح للتواصل.');
      return;
    }

    const quote = calculateDeliveryQuote(
      { lat: newPickupLat, lng: newPickupLng },
      { lat: newDropoffLat, lng: newDropoffLng },
      newServiceType,
      newVehicleType,
      pricingConfig
    );

    const pickedCourier =
      newCourierId === 'unassigned'
        ? null
        : couriers.find((c) => c.id === newCourierId) ?? null;

    setBusyAction(true);
    setToastMsg(null);
    try {
      await onCreateOrderAdmin({
        customerName: cleanName.slice(0, VALIDATION_LIMITS.customerNameMax),
        customerPhone: cleanPhone.slice(0, VALIDATION_LIMITS.customerPhoneMax),
        serviceType: newServiceType,
        vehicleType: newVehicleType,
        pickupAddress: newPickupAddress.trim().slice(0, VALIDATION_LIMITS.addressMax),
        pickupLat: newPickupLat,
        pickupLng: newPickupLng,
        dropoffAddress: newDropoffAddress.trim().slice(0, VALIDATION_LIMITS.addressMax),
        dropoffLat: newDropoffLat,
        dropoffLng: newDropoffLng,
        courierId: pickedCourier ? pickedCourier.id : 'unassigned',
        courierName: pickedCourier ? pickedCourier.name : 'بانتظار قبول كابتن',
        packageNotes: newPackageNotes.trim().slice(0, VALIDATION_LIMITS.packageNotesMax),
        paymentMethod: newPaymentMethod,
        priceSar: quote.priceSar,
        estimatedMinutes: quote.estimatedMinutes,
      });
      setShowCreateOrderForm(false);
      setNewCustomerName('');
      setNewPackageNotes('');
      notify(
        'success',
        'تمت إضافة الرحلة بنجاح وإرسالها إلى قائمة الرحلات الواردة في تطبيق الكابتن.'
      );
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'تعذر إضافة الطلب حالياً.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const openNewCourierForm = () => {
    setActiveTab('couriers');
    setEditingCourierId(null);
    setCourierCode(
      generateUniqueCaptainCode('sedan', Object.values(captainCodeMap))
    );
    setCourierName('');
    setCourierPhone('');
    setCourierPlateNumber('');
    setCourierVehicleType('sedan');
    setCourierVehicleModel('');
    setCourierNationalId('');
    setCourierCityArea('تفرغ زينة ولكصر');
    setCourierSpecialty('توصيل الطرود والمستندات داخل مقاطعات نواكشوط');
    setCourierAvailable(true);
    setShowCourierForm(true);
  };

  const openEditCourierForm = (
    c: Courier & { liveRating: number; liveReviewCount: number }
  ) => {
    const priv = courierPrivateMap[c.id];
    setActiveTab('couriers');
    setEditingCourierId(c.id);
    setCourierCode(captainCodeMap[c.id] ?? '');
    setCourierName(c.name);
    setCourierPhone(priv?.phone ?? '');
    setCourierPlateNumber(priv?.plateNumber ?? '');
    setCourierVehicleType(c.vehicleType);
    setCourierVehicleModel(priv?.vehicleModel ?? c.vehicleLabel);
    setCourierNationalId(priv?.nationalId ?? '');
    setCourierCityArea(c.cityArea);
    setCourierSpecialty(c.specialty);
    setCourierAvailable(c.isAvailable);
    setShowCourierForm(true);
  };

  const handleCourierFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = courierName
      .trim()
      .slice(0, VALIDATION_LIMITS.customerNameMax);
    const cleanPhone = courierPhone
      .trim()
      .slice(0, VALIDATION_LIMITS.courierPhoneMax);
    const cleanPlate = courierPlateNumber
      .trim()
      .toUpperCase()
      .slice(0, VALIDATION_LIMITS.plateNumberMax);
    const cleanVehicleModel = courierVehicleModel
      .trim()
      .slice(0, VALIDATION_LIMITS.vehicleModelMax);
    const cleanNationalId = courierNationalId
      .trim()
      .slice(0, VALIDATION_LIMITS.nationalIdMax);
    const cleanCityArea = courierCityArea.trim().slice(0, 80);
    const cleanSpecialty = courierSpecialty.trim().slice(0, 200);

    if (cleanName.length < VALIDATION_LIMITS.customerNameMin) {
      notify('error', 'يرجى إدخال الاسم الكامل للمندوب.');
      return;
    }
    if (cleanPhone.length < VALIDATION_LIMITS.courierPhoneMin) {
      notify('error', 'يرجى إدخال رقم هاتف صحيح للمندوب (٦ أرقام على الأقل).');
      return;
    }
    if (cleanNationalId.length < VALIDATION_LIMITS.nationalIdMin) {
      notify('error', 'يرجى إدخال الرقم الوطني للمندوب بشكل صحيح.');
      return;
    }
    if (cleanVehicleModel.length < VALIDATION_LIMITS.vehicleModelMin) {
      notify('error', 'يرجى إدخال نوع أو طراز السيارة.');
      return;
    }
    if (cleanPlate.length < VALIDATION_LIMITS.plateNumberMin) {
      notify('error', 'يرجى إدخال رقم لوحة السيارة.');
      return;
    }
    if (cleanCityArea.length < 2) {
      notify('error', 'يرجى تحديد مقاطعات التغطية في نواكشوط.');
      return;
    }

    const vehicleCategoryLabel =
      VEHICLE_OPTIONS.find((v) => v.id === courierVehicleType)?.label ??
      'سيارة';
    const computedVehicleLabel = `${vehicleCategoryLabel} — ${cleanVehicleModel}`.slice(
      0,
      60
    );

    const existing = editingCourierId
      ? couriers.find((c) => c.id === editingCourierId)
      : undefined;

    const requiredPrefix = getCaptainCodePrefix(courierVehicleType);
    const cleanedCode = normalizeCaptainCode(courierCode);
    const otherCodes = Object.entries(captainCodeMap)
      .filter(([id]) => id !== existing?.id)
      .map(([, code]) => code);
    if (cleanedCode) {
      if (!isValidCaptainCode(cleanedCode)) {
        notify(
          'error',
          `صيغة معرف الكابتن غير صحيحة. يجب أن يبدأ بـ ${requiredPrefix} متبوعاً بـ 4 أرقام.`
        );
        return;
      }
      if (!cleanedCode.startsWith(requiredPrefix)) {
        notify(
          'error',
          courierVehicleType === 'motorcycle'
            ? 'معرف الدراجة النارية يجب أن يبدأ بالحرف M متبوعاً بـ 4 أرقام.'
            : 'معرف السيارة/الفان يجب أن يبدأ بالحرف V متبوعاً بـ 4 أرقام.'
        );
        return;
      }
      if (otherCodes.includes(cleanedCode)) {
        notify(
          'error',
          `المعرف ${cleanedCode} مستخدم بالفعل لكابتن آخر. اضغط توليد جديد لاختيار معرف فريد.`
        );
        return;
      }
    }
    const finalCaptainCode =
      cleanedCode || generateUniqueCaptainCode(courierVehicleType, otherCodes);

    setBusyAction(true);
    setToastMsg(null);
    try {
      await onSaveCourierAdmin({
        id: existing?.id,
        captainCode: finalCaptainCode,
        name: cleanName,
        vehicleType: courierVehicleType,
        vehicleLabel: computedVehicleLabel,
        cityArea: cleanCityArea,
        specialty: cleanSpecialty,
        isAvailable: courierAvailable,
        isPublic: true,
        phone: cleanPhone,
        plateNumber: cleanPlate,
        vehicleModel: cleanVehicleModel,
        nationalId: cleanNationalId,
        avatarUrl: existing?.avatarUrl,
        completedDeliveries: existing?.completedDeliveries,
        baseRating: existing?.baseRating,
        baseReviews: existing?.baseReviews,
        currentLat: existing?.currentLat ?? NOUAKCHOTT_CENTER.lat,
        currentLng: existing?.currentLng ?? NOUAKCHOTT_CENTER.lng,
        isSuspended: existing?.isSuspended ?? false,
        suspensionReason: existing?.suspensionReason ?? '',
      });
      setShowCourierForm(false);
      setEditingCourierId(null);
      notify(
        'success',
        existing
          ? `تم تحديث وحفظ بيانات تسجيل المندوب ${cleanName}.`
          : `تم تسجيل المندوب ${cleanName} وحفظ بياناته الأساسية بنجاح.`
      );
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'تعذر حفظ بيانات المندوب.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleToggleCourierAvailability = async (
    c: Courier & { liveRating: number; liveReviewCount: number }
  ) => {
    if (c.isSuspended) {
      notify(
        'error',
        `الكابتن ${c.name} معلق إدارياً. استخدم زر "رفع التعليق" لإعادة تفعيل حسابه.`
      );
      return;
    }
    setBusyAction(true);
    setToastMsg(null);
    try {
      await onSaveCourierAdmin({
        id: c.id,
        name: c.name,
        vehicleType: c.vehicleType,
        vehicleLabel: c.vehicleLabel,
        cityArea: c.cityArea,
        specialty: c.specialty,
        isAvailable: !c.isAvailable,
        isPublic: c.isPublic,
        avatarUrl: c.avatarUrl,
        completedDeliveries: c.completedDeliveries,
        baseRating: c.baseRating,
        baseReviews: c.baseReviews,
        currentLat: c.currentLat,
        currentLng: c.currentLng,
        isSuspended: false,
        suspensionReason: '',
      });
      notify(
        'success',
        !c.isAvailable
          ? `تم تفعيل توفر المندوب ${c.name}.`
          : `تم تعيين المندوب ${c.name} كغير متاح مؤقتاً.`
      );
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'تعذر تحديث حالة المندوب.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmSuspendCourier = async (courier: Courier) => {
    setBusyAction(true);
    setToastMsg(null);
    try {
      await onToggleSuspendCourierAdmin(courier, true, suspensionReasonDraft);
      setSuspendingCourierId(null);
      setSuspensionReasonDraft('');
      notify(
        'success',
        `تم تعليق الكابتن ${courier.name} إدارياً وإيقاف استقباله للطلبات فوراً.`
      );
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'تعذر تعليق الكابتن حالياً.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleUnsuspendCourier = async (courier: Courier) => {
    setBusyAction(true);
    setToastMsg(null);
    try {
      await onToggleSuspendCourierAdmin(courier, false);
      notify(
        'success',
        `تم رفع التعليق عن الكابتن ${courier.name}، ويمكنه الآن العودة للعمل وتفعيل الاتصال.`
      );
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'تعذر رفع التعليق عن الكابتن.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteCourier = async (courierId: string) => {
    setBusyAction(true);
    setToastMsg(null);
    try {
      await onDeleteCourierAdmin(courierId);
      setConfirmDeleteCourierId(null);
      notify('success', 'تمت إزالة المندوب من السجل.');
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'تعذر حذف المندوب.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleSaveCommissionRate = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(commissionDraft);
    if (
      !Number.isFinite(parsed) ||
      parsed < 0 ||
      parsed > VALIDATION_LIMITS.maxCommissionRatePercent
    ) {
      notify(
        'error',
        `يرجى إدخال نسبة عمولة صحيحة بين 0٪ و ${VALIDATION_LIMITS.maxCommissionRatePercent}٪.`
      );
      return;
    }
    setBusyAction(true);
    setToastMsg(null);
    try {
      await onUpdateCommissionRateAdmin(parsed);
      notify(
        'success',
        `تم حفظ نسبة عمولة الإدارة (${Math.round(parsed * 10) / 10}٪) وسيتم تطبيقها تلقائياً على الكباتن.`
      );
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'تعذر حفظ نسبة العمولة.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleCourierWalletAction = async (
    courier: Courier,
    type: 'topup' | 'commission'
  ) => {
    const rawAmount = walletAmountByCourier[courier.id] ?? '';
    const amount = Number(rawAmount);
    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > VALIDATION_LIMITS.walletMaxAmount
    ) {
      notify(
        'error',
        `يرجى إدخال مبلغ صحيح في خانة الشحن/العمولة للكابتن ${courier.name}.`
      );
      return;
    }

    setWalletBusyCourierId(courier.id);
    setToastMsg(null);
    try {
      const note = walletNoteByCourier[courier.id] ?? '';
      await onWalletOperationAdmin({
        courierId: courier.id,
        courierName: courier.name,
        type,
        amount,
        note,
      });
      setWalletAmountByCourier((prev) => ({ ...prev, [courier.id]: '' }));
      setWalletNoteByCourier((prev) => ({ ...prev, [courier.id]: '' }));
      notify(
        'success',
        type === 'topup'
          ? `تم شحن محفظة الكابتن ${courier.name} بمبلغ ${Math.round(amount).toLocaleString('ar-MR')} ${CURRENCY_LABEL} وتسميعه فوراً في محفظته.`
          : `تم اقتطاع عمولة بقيمة ${Math.round(amount).toLocaleString('ar-MR')} ${CURRENCY_LABEL} من محفظة ${courier.name}.`
      );
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'تعذر تنفيذ عملية المحفظة.'
      );
    } finally {
      setWalletBusyCourierId(null);
    }
  };

  const walletTotals = useMemo(() => {
    const list = Object.values(walletsMap);
    return {
      totalBalance: list.reduce((acc, w) => acc + w.balance, 0),
      totalRecharged: list.reduce((acc, w) => acc + w.totalRecharged, 0),
      totalCommissions: list.reduce(
        (acc, w) => acc + w.totalCommissionDeducted,
        0
      ),
    };
  }, [walletsMap]);

  const suspendedCouriersCount = useMemo(
    () => couriers.filter((c) => c.isSuspended).length,
    [couriers]
  );

  const filteredCouriers = useMemo(() => {
    if (courierStatusFilter === 'suspended') {
      return couriers.filter((c) => c.isSuspended);
    }
    if (courierStatusFilter === 'active') {
      return couriers.filter((c) => !c.isSuspended);
    }
    return couriers;
  }, [couriers, courierStatusFilter]);

  const potentialTrips = useMemo(
    () =>
      buildPotentialTrips({
        orders,
        couriers,
        stores,
        places: nouakchottPlaces,
        commissionRatePercent,
      }),
    [orders, couriers, stores, nouakchottPlaces, commissionRatePercent]
  );

  const filteredPotentialTrips = useMemo(() => {
    if (potentialTripFilter === 'pending_order') {
      return potentialTrips.filter((t) => t.kind === 'pending_order');
    }
    if (potentialTripFilter === 'suggested') {
      return potentialTrips.filter((t) => t.kind !== 'pending_order');
    }
    return potentialTrips;
  }, [potentialTrips, potentialTripFilter]);

  const handleDispatchPotentialToNearest = async (
    trip: PotentialTripCandidate
  ) => {
    if (!trip.nearestCourier) {
      notify(
        'error',
        'لا يوجد كابتن متصل غير معلق حالياً قرب نقطة الانطلاق.'
      );
      return;
    }
    const targetCourier = trip.nearestCourier.courier;
    setBusyPotentialTripId(trip.id);
    setToastMsg(null);
    try {
      if (trip.order) {
        await onUpdateOrderAdmin(trip.order.id, {
          status: 'picked_up',
          routeProgress: 30,
          courierId: targetCourier.id,
          courierName: targetCourier.name,
        });
        notify(
          'success',
          `تم توجيه الطلب ${trip.order.trackingCode} فوراً إلى أقرب كابتن (${targetCourier.name}).`
        );
      } else {
        await onCreateOrderAdmin({
          customerName: trip.customerName.slice(
            0,
            VALIDATION_LIMITS.customerNameMax
          ),
          customerPhone: trip.customerPhone.slice(
            0,
            VALIDATION_LIMITS.customerPhoneMax
          ),
          serviceType: trip.serviceType,
          vehicleType: trip.vehicleType,
          pickupAddress: trip.pickupAddress.slice(
            0,
            VALIDATION_LIMITS.addressMax
          ),
          pickupLat: trip.pickupLat,
          pickupLng: trip.pickupLng,
          dropoffAddress: trip.dropoffAddress.slice(
            0,
            VALIDATION_LIMITS.addressMax
          ),
          dropoffLat: trip.dropoffLat,
          dropoffLng: trip.dropoffLng,
          courierId: targetCourier.id,
          courierName: targetCourier.name,
          packageNotes: trip.packageNotes.slice(
            0,
            VALIDATION_LIMITS.packageNotesMax
          ),
          paymentMethod: trip.paymentMethod,
          priceSar: trip.priceSar,
          estimatedMinutes: trip.estimatedMinutes,
        });
        notify(
          'success',
          `تم إرسال المشوار المحتمل مباشرة إلى الكابتن ${targetCourier.name} (${trip.priceSar} ${CURRENCY_LABEL}).`
        );
      }
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'تعذر توجيه المشوار للكابتن.'
      );
    } finally {
      setBusyPotentialTripId(null);
    }
  };

  const handleBroadcastPotentialTrip = async (
    trip: PotentialTripCandidate
  ) => {
    setBusyPotentialTripId(trip.id);
    setToastMsg(null);
    try {
      if (trip.order) {
        await onUpdateOrderAdmin(trip.order.id, {
          status: 'pending',
          routeProgress: 0,
          courierId: 'unassigned',
          courierName: 'بانتظار قبول كابتن',
        });
        notify(
          'success',
          `تم طرح الطلب ${trip.order.trackingCode} لجميع الكباتن المتاحين في قائمة الرحلات الواردة.`
        );
      } else {
        await onCreateOrderAdmin({
          customerName: trip.customerName.slice(
            0,
            VALIDATION_LIMITS.customerNameMax
          ),
          customerPhone: trip.customerPhone.slice(
            0,
            VALIDATION_LIMITS.customerPhoneMax
          ),
          serviceType: trip.serviceType,
          vehicleType: trip.vehicleType,
          pickupAddress: trip.pickupAddress.slice(
            0,
            VALIDATION_LIMITS.addressMax
          ),
          pickupLat: trip.pickupLat,
          pickupLng: trip.pickupLng,
          dropoffAddress: trip.dropoffAddress.slice(
            0,
            VALIDATION_LIMITS.addressMax
          ),
          dropoffLat: trip.dropoffLat,
          dropoffLng: trip.dropoffLng,
          courierId: 'unassigned',
          courierName: 'بانتظار قبول كابتن',
          packageNotes: trip.packageNotes.slice(
            0,
            VALIDATION_LIMITS.packageNotesMax
          ),
          paymentMethod: trip.paymentMethod,
          priceSar: trip.priceSar,
          estimatedMinutes: trip.estimatedMinutes,
        });
        notify(
          'success',
          `تم طرح المشوار "${trip.title}" لجميع الكباتن في نواكشوط للقبول أو الرفض.`
        );
      }
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'تعذر طرح المشوار للكباتن.'
      );
    } finally {
      setBusyPotentialTripId(null);
    }
  };

  const handleCustomizePotentialTrip = (trip: PotentialTripCandidate) => {
    setNewCustomerName(trip.customerName);
    setNewCustomerPhone(trip.customerPhone);
    setNewServiceType(trip.serviceType);
    setNewVehicleType(trip.vehicleType);
    setNewPickupAddress(trip.pickupAddress);
    setNewPickupLat(trip.pickupLat);
    setNewPickupLng(trip.pickupLng);
    setNewDropoffAddress(trip.dropoffAddress);
    setNewDropoffLat(trip.dropoffLat);
    setNewDropoffLng(trip.dropoffLng);
    setNewCourierId(trip.nearestCourier?.courier.id ?? 'unassigned');
    setNewPaymentMethod(trip.paymentMethod);
    setNewPackageNotes(trip.packageNotes);
    setActiveTab('orders');
    setShowCreateOrderForm(true);
  };

  const handleToggleReviewVisibility = async (rev: DeliveryReview) => {
    setBusyAction(true);
    setToastMsg(null);
    try {
      await onToggleReviewVisibilityAdmin(rev.id, !rev.isPublic);
      notify(
        'success',
        !rev.isPublic
          ? 'تم إظهار المراجعة للعملاء.'
          : 'تم إخفاء المراجعة عن الواجهة العامة.'
      );
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'تعذر تحديث حالة المراجعة.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    setBusyAction(true);
    setToastMsg(null);
    try {
      await onDeleteReviewAdmin(reviewId);
      setConfirmDeleteReviewId(null);
      notify('success', 'تم حذف المراجعة نهائياً.');
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'تعذر حذف المراجعة.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  // Commercial Store Admin Handlers
  const openNewStoreForm = () => {
    setEditingStoreId(null);
    setStoreName('');
    setStorePhone('');
    setStoreOwnerName('');
    setStoreLocationAddress('نواكشوط — تفرغ زينة');
    setStoreLat(NOUAKCHOTT_CENTER.lat);
    setStoreLng(NOUAKCHOTT_CENTER.lng);
    setStoreStatus('active');
    setShowStoreForm(true);
    setActiveTab('stores');
  };

  const openEditStoreForm = (st: CommercialStore) => {
    setEditingStoreId(st.id);
    setStoreName(st.storeName);
    setStorePhone(st.phone);
    setStoreOwnerName(st.ownerName);
    setStoreLocationAddress(st.locationAddress);
    setStoreLat(st.lat);
    setStoreLng(st.lng);
    setStoreStatus(st.status);
    setShowStoreForm(true);
    setActiveTab('stores');
  };

  const handleSaveStoreForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = storeName.trim();
    const cleanPhone = storePhone.trim();
    const cleanOwner = storeOwnerName.trim();
    const cleanLocation = storeLocationAddress.trim();

    if (cleanName.length < VALIDATION_LIMITS.storeNameMin) {
      notify('error', 'يرجى إدخال اسم المحل التجاري.');
      return;
    }
    if (cleanPhone.length < VALIDATION_LIMITS.storePhoneMin) {
      notify('error', 'يرجى إدخال رقم هاتف صحيح للمحل.');
      return;
    }
    if (cleanOwner.length < VALIDATION_LIMITS.ownerNameMin) {
      notify('error', 'يرجى إدخال اسم مالك المحل.');
      return;
    }
    if (cleanLocation.length < VALIDATION_LIMITS.addressMin) {
      notify('error', 'يرجى إدخال موقع المحل في نواكشوط.');
      return;
    }

    setBusyAction(true);
    setToastMsg(null);
    try {
      await onSaveStoreAdmin({
        id: editingStoreId || undefined,
        storeName: cleanName,
        ownerName: cleanOwner,
        phone: cleanPhone,
        locationAddress: cleanLocation,
        lat: storeLat,
        lng: storeLng,
        status: storeStatus,
      });
      setShowStoreForm(false);
      setEditingStoreId(null);
      notify(
        'success',
        editingStoreId
          ? `تم تحديث بيانات المحل ${cleanName}.`
          : `تم تسجيل المحل ${cleanName} بنجاح.`
      );
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'تعذر حفظ بيانات المحل التجاري.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleChangeStoreStatus = async (
    st: CommercialStore,
    nextStatus: StoreStatus
  ) => {
    setBusyAction(true);
    setToastMsg(null);
    try {
      await onSaveStoreAdmin({
        id: st.id,
        storeName: st.storeName,
        ownerName: st.ownerName,
        phone: st.phone,
        locationAddress: st.locationAddress,
        lat: st.lat,
        lng: st.lng,
        status: nextStatus,
      });
      notify(
        'success',
        `تم تحديث حالة المحل ${st.storeName} إلى: ${STORE_STATUS_META[nextStatus].label}.`
      );
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'تعذر تحديث حالة المحل.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteStore = async (storeId: string) => {
    setBusyAction(true);
    setToastMsg(null);
    try {
      await onDeleteStoreAdmin(storeId);
      setConfirmDeleteStoreId(null);
      notify('success', 'تم حذف المحل التجاري من السجل.');
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'تعذر حذف المحل التجاري.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  // Gate 1: Signed-out State
  if (!user) {
    return (
      <section className="min-h-[calc(100vh-4rem)] bg-slate-50 py-14 px-4">
        <div className="max-w-lg mx-auto bg-white border border-slate-200 rounded-xl p-8 text-center">
          <div className="w-12 h-12 rounded-lg bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center mx-auto mb-4">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 mb-2">
            الدخول إلى واجهة الإدارة
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed mb-6">
            هذه الواجهة مخصصة لإدارة طلبات التوصيل في نواكشوط، تعيين المندوبين، ومتابعة التقييمات. سجل الدخول بحساب الإدارة المعتمد للمتابعة.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void onSignIn()}
              className="px-6 py-2.5 bg-teal-700 text-white text-sm font-semibold rounded-lg hover:bg-teal-800 transition-colors cursor-pointer"
            >
              تسجيل الدخول بحساب الإدارة
            </button>
            <button
              type="button"
              onClick={onExitAdmin}
              className="px-5 py-2.5 border border-slate-300 text-slate-700 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              العودة لواجهة الزبون
            </button>
          </div>
        </div>
      </section>
    );
  }

  // Gate 2: Checking Admin Role
  if (isCheckingAdmin) {
    return (
      <section className="min-h-[calc(100vh-4rem)] bg-slate-50 py-14 px-4">
        <div className="max-w-3xl mx-auto space-y-4">
          <div className="h-10 w-64 bg-slate-200 rounded-lg animate-pulse" />
          <div className="h-48 bg-white border border-slate-200 rounded-xl animate-pulse" />
        </div>
      </section>
    );
  }

  // Gate 3: Non-admin & Non-active-staff User
  if (!isAdmin && !isActiveStaff) {
    const isPausedStaff = Boolean(staffProfile && !staffProfile.isActive);
    return (
      <section className="min-h-[calc(100vh-4rem)] bg-slate-50 py-14 px-4">
        <div className="max-w-lg mx-auto bg-white border border-slate-200 rounded-xl p-8 text-center">
          <div className="w-12 h-12 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto mb-4">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 mb-2">
            {isPausedStaff ? 'تم إيقاف صلاحية الوصول مؤقتاً' : 'صلاحية الإدارة مطلوبة'}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed mb-3">
            الحساب المسجل حالياً (
            <span className="font-mono text-slate-900" dir="ltr">
              {user.email}
            </span>
            ){' '}
            {isPausedStaff
              ? 'مضاف كمساعد لكن المدير الرئيسي قام بإيقاف صلاحياته مؤقتاً.'
              : 'لا يملك صلاحيات الإدارة.'}
          </p>
          <p className="text-xs text-slate-500 mb-6">
            {isPausedStaff
              ? 'يرجى التواصل مع المدير الرئيسي لإعادة تفعيل حسابك.'
              : 'يرجى تسجيل الدخول بالحساب الإداري المعتمد أو حساب مساعد مصرح به.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>تسجيل الخروج وتبديل الحساب</span>
            </button>
            <button
              type="button"
              onClick={onExitAdmin}
              className="px-5 py-2.5 border border-slate-300 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              العودة لواجهة الزبون
            </button>
          </div>
        </div>
      </section>
    );
  }

  const allNavItems: Array<{
    id: AdminTab;
    label: string;
    icon: React.ReactNode;
    count?: number;
  }> = [
    {
      id: 'overview',
      label: 'نظرة عامة',
      icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'voice',
      label: 'الطلبات الصوتية',
      icon: <Mic className="w-4 h-4 shrink-0" />,
      count: voiceOrders.filter((v) => v.status === 'pending').length || voiceOrders.length,
    },
    {
      id: 'potential',
      label: 'المشاوير المحتملة',
      icon: <Compass className="w-4 h-4 shrink-0" />,
      count: potentialTrips.length,
    },
    {
      id: 'orders',
      label: 'إدارة الطلبات',
      icon: <Package className="w-4 h-4 shrink-0" />,
      count: orders.length,
    },
    {
      id: 'couriers',
      label: 'المندوبون والأسطول',
      icon: <Truck className="w-4 h-4 shrink-0" />,
      count: couriers.length,
    },
    {
      id: 'stores',
      label: 'المحلات التجارية',
      icon: <Store className="w-4 h-4 shrink-0" />,
      count: stores.length,
    },
    {
      id: 'reviews',
      label: 'إدارة التقييمات',
      icon: <MessageSquareText className="w-4 h-4 shrink-0" />,
      count: reviews.length,
    },
    {
      id: 'pricing',
      label: 'التسعير والعروض',
      icon: <BadgePercent className="w-4 h-4 shrink-0" />,
      count: promoCodes.length,
    },
    {
      id: 'staff',
      label: 'فريق العمل والصلاحيات',
      icon: <UserCog className="w-4 h-4 shrink-0" />,
      count: staffMembers.length,
    },
  ];

  const navItems = allNavItems.filter((item) => allowedTabs.includes(item.id));

  const activeNavTitle =
    navItems.find((n) => n.id === activeTab)?.label ?? navItems[0]?.label ?? 'نظرة عامة';

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-slate-50 flex flex-col lg:flex-row">
      {/* Dark Slate Operations Sidebar Navigation */}
      <aside className="lg:w-64 shrink-0 bg-slate-900 text-slate-100 flex flex-col justify-between">
        <div>
          <div className="px-5 py-5 border-b border-slate-800">
            <p className="text-xs font-semibold text-teal-400 mb-1 tracking-wide">
              عمليات نواكشوط
            </p>
            <h1 className="text-lg font-bold text-white tracking-tight">
              مركز الإدارة والتحكم
            </h1>
            <p
              className="text-xs text-slate-400 mt-1.5 truncate font-mono"
              dir="ltr"
            >
              {user.email}
            </p>
          </div>

          <nav className="p-3 flex lg:flex-col gap-1.5 overflow-x-auto">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-teal-700 text-white'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  {typeof item.count === 'number' && (
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        active ? 'text-teal-100' : 'text-slate-400'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="hidden lg:block p-4 border-t border-slate-800 space-y-3">
          <div className="text-xs text-slate-400 leading-relaxed">
            <p className="font-semibold text-slate-200 mb-0.5">
              تغطية الأسطول الآن
            </p>
            <p className="tabular-nums">
              {couriers.filter((c) => c.isAvailable && !c.isSuspended).length} من{' '}
              {couriers.length} مندوبين متاحين
            </p>
            {suspendedCouriersCount > 0 && (
              <p className="tabular-nums text-rose-300 mt-0.5">
                {suspendedCouriersCount} كابتن معلق إدارياً
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onExitAdmin}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-100 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>العودة لواجهة الزبون</span>
          </button>
        </div>
      </aside>

      {/* Main Admin Workspace */}
      <div className="flex-1 min-w-0">
        {/* Top Workspace Contextual Bar */}
        <div className="bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>لوحة الإدارة</span>
              <span aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900">
                {activeNavTitle}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowExportModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 bg-white text-slate-800 text-xs font-semibold rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5 text-teal-700" />
                <span>تصدير المسجلين PDF</span>
              </button>
            )}
            {canManageOrders && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('orders');
                  setShowCreateOrderForm(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-teal-700 bg-teal-50 text-teal-800 text-xs font-semibold rounded-lg hover:bg-teal-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة رحلة / طلب</span>
              </button>
            )}
            {canManageStores && (
              <button
                type="button"
                onClick={openNewStoreForm}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 bg-white text-slate-800 text-xs font-semibold rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Store className="w-3.5 h-3.5 text-teal-700" />
                <span>تسجيل محل</span>
              </button>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={openNewCourierForm}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-teal-700 text-white text-xs font-semibold rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة مندوب</span>
              </button>
            )}
            <button
              type="button"
              onClick={onExitAdmin}
              className="lg:hidden inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>واجهة الزبون</span>
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
          {isActiveStaff && staffProfile && (
            <div className="px-4 py-3 rounded-xl border border-teal-200 bg-teal-50/80 text-teal-950 text-xs flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold">
                <UserCog className="w-4 h-4 text-teal-700 shrink-0" />
                <span>
                  دخول مساعد بصلاحيات محدودة: {staffProfile.displayName} (
                  {staffProfile.roleLabel})
                </span>
              </div>
              <span className="text-[11px] text-teal-800">
                تظهر لك الأقسام المصرح بها فقط — الحذف، المحافظ، العمولة، وتصدير PDF
                محصورة بالمدير الرئيسي.
              </span>
            </div>
          )}
          {toastMsg && (
            <div
              className={`px-4 py-3 rounded-lg border text-xs flex items-center justify-between gap-3 ${
                toastMsg.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              <span className="inline-flex items-center gap-2 font-medium">
                <Check className="w-4 h-4 shrink-0" />
                <span>{toastMsg.text}</span>
              </span>
              <button
                type="button"
                onClick={() => setToastMsg(null)}
                className="text-xs underline cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          )}

          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* 4-Column Flat KPI Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-slate-200 bg-white">
                <div className="p-5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500">
                      إجمالي الطلبات
                    </span>
                    <Package className="w-4 h-4 text-slate-400 shrink-0" />
                  </div>
                  <p className="text-3xl font-bold text-slate-900 tabular-nums">
                    {metrics.totalOrders}
                  </p>
                  <p className="text-xs text-slate-600 tabular-nums">
                    {metrics.pendingCount} طلبات بانتظار التوجيه
                  </p>
                </div>

                <div className="p-5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500">
                      نشطة في الميدان
                    </span>
                    <Navigation className="w-4 h-4 text-teal-700 shrink-0" />
                  </div>
                  <p className="text-3xl font-bold text-teal-700 tabular-nums">
                    {metrics.activeCount}
                  </p>
                  <p className="text-xs text-slate-600 tabular-nums">
                    {couriers.filter((c) => c.isAvailable && !c.isSuspended).length} مندوبين متاحين
                    حالياً
                  </p>
                </div>

                <div className="p-5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500">
                      الطلبات المكتملة
                    </span>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  </div>
                  <p className="text-3xl font-bold text-slate-900 tabular-nums">
                    {metrics.deliveredCount}
                  </p>
                  <div className="space-y-1">
                    <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 rounded-full transition-all"
                        style={{ width: `${metrics.completionRate}%` }}
                      />
                    </div>
                    <p className="text-xs text-slate-600 tabular-nums">
                      معدل الإنجاز {metrics.completionRate}٪
                    </p>
                  </div>
                </div>

                <div className="p-5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500">
                      إجمالي قيمة التوصيل
                    </span>
                    <Wallet className="w-4 h-4 text-slate-400 shrink-0" />
                  </div>
                  <p className="text-3xl font-bold text-slate-900 tabular-nums">
                    {metrics.revenue.toLocaleString('ar-MR')}{' '}
                    <span className="text-sm font-semibold text-slate-500">
                      {CURRENCY_LABEL}
                    </span>
                  </p>
                  <p className="text-xs text-slate-600 tabular-nums">
                    متوسط رضا العملاء {metrics.avgRating.toFixed(1)} / ٥
                  </p>
                </div>
              </div>

              {/* 2-Column Analytical Breakdown Strip */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <h2 className="text-sm font-bold text-slate-900">
                      توزيع الطلبات حسب المرحلة
                    </h2>
                    <span className="text-xs text-slate-500 tabular-nums">
                      الإجمالي {metrics.totalOrders}
                    </span>
                  </div>

                  <div className="space-y-3">
                    {metrics.statusBreakdown.map((row) => (
                      <div key={row.status} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-800">
                            {row.label}
                          </span>
                          <span className="font-mono text-slate-600 tabular-nums">
                            {row.count} ({row.pct}٪)
                          </span>
                        </div>
                        <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${STATUS_BAR_COLORS[row.status]}`}
                            style={{ width: `${row.pct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-4">
                      <h2 className="text-sm font-bold text-slate-900">
                        توزيع الأسطول والإيرادات حسب المركبة
                      </h2>
                      <span className="text-xs text-slate-500">نواكشوط</span>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {metrics.vehicleBreakdown.map((v) => (
                        <div
                          key={v.id}
                          className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                        >
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-slate-900">
                                {v.label}
                              </span>
                              <span className="font-mono text-slate-600 tabular-nums">
                                {v.count} طلب ({v.pct}٪)
                              </span>
                            </div>
                            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-slate-900 rounded-full"
                                style={{ width: `${v.pct}%` }}
                              />
                            </div>
                          </div>

                          <div className="text-left shrink-0 w-28">
                            <span className="text-xs font-mono font-bold text-teal-800 tabular-nums">
                              {v.revenue.toLocaleString('ar-MR')} {CURRENCY_LABEL}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                    <span>حالة المراجعات المنشورة</span>
                    <span className="font-mono tabular-nums text-slate-900 font-semibold">
                      {metrics.publicReviewsCount} منشور ·{' '}
                      {metrics.hiddenReviewsCount} مخفي
                    </span>
                  </div>
                </div>
              </div>

              {/* Nouakchott Operations Live Map */}
              <AdminOperationsMap
                orders={orders}
                couriers={couriers}
                potentialTrips={potentialTrips}
                selectedOrderId={inspectedOrder?.id ?? null}
                selectedPotentialTripId={selectedPotentialTripId}
                onSelectOrder={(id) => {
                  const found = orders.find((o) => o.id === id);
                  if (found) {
                    selectOrderForInspection(found);
                  }
                }}
                onSelectPotentialTrip={(trip) =>
                  setSelectedPotentialTripId(trip.id)
                }
              />

              {/* Potential Trips Live Queue right on Admin Overview */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-violet-50 border border-violet-200 text-violet-700 flex items-center justify-center shrink-0">
                      <Compass className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">
                        المشاوير المحتملة في نواكشوط
                      </h2>
                      <p className="text-xs text-slate-500">
                        الطلبات المعلقة ومسارات المتاجر والأحياء الجاهزة للتوجيه إلى أقرب كابتن متاح
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('potential')}
                    className="text-xs font-semibold text-violet-700 hover:underline cursor-pointer"
                  >
                    إدارة كل المشاوير المحتملة ({potentialTrips.length})
                  </button>
                </div>

                {potentialTrips.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-600">
                    لا توجد مشاوير محتملة حالياً.
                  </div>
                ) : (
                  <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {potentialTrips.slice(0, 6).map((trip) => {
                      const isBusy = busyPotentialTripId === trip.id;
                      const isHighlighted = selectedPotentialTripId === trip.id;
                      return (
                        <div
                          key={trip.id}
                          className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                            isHighlighted
                              ? 'border-violet-600 bg-violet-50/40'
                              : trip.kind === 'pending_order'
                                ? 'border-amber-200 bg-amber-50/30'
                                : 'border-slate-200 bg-white'
                          }`}
                        >
                          <div className="space-y-2.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border mb-1.5 ${
                                    trip.kind === 'pending_order'
                                      ? 'bg-amber-100 border-amber-200 text-amber-900'
                                      : trip.kind === 'store_dispatch'
                                        ? 'bg-teal-50 border-teal-200 text-teal-800'
                                        : 'bg-violet-50 border-violet-200 text-violet-800'
                                  }`}
                                >
                                  <Sparkles className="w-3 h-3" />
                                  <span>
                                    {trip.kind === 'pending_order'
                                      ? 'طلب معلق بانتظار التوجيه'
                                      : trip.kind === 'store_dispatch'
                                        ? 'مشوار محتمل من متجر'
                                        : 'مسار محتمل نشط'}
                                  </span>
                                </span>
                                <h3 className="text-sm font-bold text-slate-900 truncate">
                                  {trip.title}
                                </h3>
                                <p className="text-xs text-slate-600 truncate">
                                  {trip.subtitle}
                                </p>
                              </div>
                              <span className="text-sm font-mono font-bold text-teal-800 tabular-nums shrink-0">
                                {trip.priceSar.toLocaleString('ar-MR')}{' '}
                                {CURRENCY_LABEL}
                              </span>
                            </div>

                            <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200/80 rounded-lg p-2.5 space-y-1">
                              <p className="truncate">
                                <strong className="text-teal-800">من:</strong>{' '}
                                {trip.pickupAddress}
                              </p>
                              <p className="truncate">
                                <strong className="text-slate-900">إلى:</strong>{' '}
                                {trip.dropoffAddress}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 tabular-nums">
                              <span className="inline-flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5 text-slate-400" />
                                {trip.distanceKm} كم · {trip.estimatedMinutes} دقيقة
                              </span>
                              <span>
                                {trip.nearestCourier
                                  ? `أقرب كابتن: ${trip.nearestCourier.courier.name} (${trip.nearestCourier.distanceToPickupKm} كم)`
                                  : 'لا يوجد كابتن متصل'}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200/80">
                            <button
                              type="button"
                              disabled={isBusy || !trip.nearestCourier}
                              onClick={() =>
                                void handleDispatchPotentialToNearest(trip)
                              }
                              className="flex-1 min-h-[34px] px-2.5 py-1.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>توجيه لأقرب كابتن</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleBroadcastPotentialTrip(trip)
                              }
                              className="min-h-[34px] px-2.5 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg cursor-pointer"
                            >
                              طرح للجميع
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedPotentialTripId(trip.id)}
                              className="min-h-[34px] px-2.5 py-1.5 border border-violet-200 bg-violet-50 hover:bg-violet-100 text-violet-800 text-xs font-semibold rounded-lg cursor-pointer"
                              title="عرض مسار المشوار المحتمل على الخريطة"
                            >
                              خريطة
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Recent Orders Queue */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
                  <h2 className="text-sm font-bold text-slate-900">
                    أحدث الطلبات الواردة
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('orders')}
                    className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                  >
                    عرض جميع الطلبات
                  </button>
                </div>

                {isLoadingOrders ? (
                  <div className="p-5 space-y-2.5">
                    {[1, 2, 3].map((i) => (
                      <div
                        key={i}
                        className="h-11 bg-slate-100 rounded animate-pulse"
                      />
                    ))}
                  </div>
                ) : orders.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-600">
                    لا توجد طلبات مسجلة حتى الآن. ستظهر الطلبات الجديدة هنا فور إنشائها من واجهة الزبون أو طرحها من المشاوير المحتملة.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-right text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                        <tr>
                          <th className="py-2.5 px-4 font-semibold">
                            رقم التتبع
                          </th>
                          <th className="py-2.5 px-4 font-semibold">العميل</th>
                          <th className="py-2.5 px-4 font-semibold">الوجهة</th>
                          <th className="py-2.5 px-4 font-semibold">المندوب</th>
                          <th className="py-2.5 px-4 font-semibold">القيمة</th>
                          <th className="py-2.5 px-4 font-semibold">الحالة</th>
                          <th className="py-2.5 px-4 font-semibold">إجراء</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {orders.slice(0, 6).map((ord) => (
                          <tr key={ord.id} className="hover:bg-slate-50/80">
                            <td className="py-3 px-4 font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                              {ord.trackingCode}
                            </td>
                            <td className="py-3 px-4 text-slate-800 whitespace-nowrap">
                              {ord.customerName}
                            </td>
                            <td className="py-3 px-4 text-slate-600 max-w-[220px] truncate">
                              {ord.dropoffAddress}
                            </td>
                            <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                              {ord.courierName}
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-900 tabular-nums whitespace-nowrap">
                              {ord.priceSar} {CURRENCY_LABEL}
                            </td>
                            <td
                              className={`py-3 px-4 whitespace-nowrap font-semibold ${STATUS_TEXT_COLORS[ord.status]}`}
                            >
                              {ORDER_STATUS_META[ord.status].label}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => {
                                  selectOrderForInspection(ord);
                                  setActiveTab('orders');
                                }}
                                className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                              >
                                توجيه وإدارة
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* POTENTIAL TRIPS TAB (المشاوير المحتملة) */}
          {activeTab === 'potential' && (
            <div className="space-y-6">
              {/* Potential Trips KPI Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-slate-200 bg-white">
                <div className="p-4 space-y-1">
                  <span className="text-xs text-slate-500">
                    إجمالي المشاوير المحتملة
                  </span>
                  <p className="text-2xl font-bold text-slate-900 tabular-nums">
                    {potentialTrips.length}
                  </p>
                </div>
                <div className="p-4 space-y-1">
                  <span className="text-xs text-slate-500">
                    طلبات معلقة بانتظار التوجيه
                  </span>
                  <p className="text-2xl font-bold text-amber-700 tabular-nums">
                    {
                      potentialTrips.filter((t) => t.kind === 'pending_order')
                        .length
                    }
                  </p>
                </div>
                <div className="p-4 space-y-1">
                  <span className="text-xs text-slate-500">
                    مشاوير المتاجر والأحياء المقترحة
                  </span>
                  <p className="text-2xl font-bold text-violet-700 tabular-nums">
                    {
                      potentialTrips.filter((t) => t.kind !== 'pending_order')
                        .length
                    }
                  </p>
                </div>
                <div className="p-4 space-y-1">
                  <span className="text-xs text-slate-500">
                    العائد المتوقع للمشاوير المعروضة
                  </span>
                  <p className="text-2xl font-bold text-teal-700 font-mono tabular-nums">
                    {potentialTrips
                      .reduce((acc, t) => acc + t.priceSar, 0)
                      .toLocaleString('ar-MR')}{' '}
                    <span className="text-xs font-sans">{CURRENCY_LABEL}</span>
                  </p>
                </div>
              </div>

              {/* Filter Bar */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
                  {(
                    [
                      { id: 'all', label: `الكل (${potentialTrips.length})` },
                      {
                        id: 'pending_order',
                        label: `طلبات معلقة (${potentialTrips.filter((t) => t.kind === 'pending_order').length})`,
                      },
                      {
                        id: 'suggested',
                        label: `مسارات مقترحة (${potentialTrips.filter((t) => t.kind !== 'pending_order').length})`,
                      },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setPotentialTripFilter(f.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        potentialTripFilter === f.id
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <p className="text-xs text-slate-500">
                  انقر على «توجيه لأقرب كابتن» أو «طرح لجميع الكباتن» لتحويل المشوار المحتمل إلى رحلة فورية.
                </p>
              </div>

              <AdminOperationsMap
                orders={orders}
                couriers={couriers}
                potentialTrips={potentialTrips}
                selectedOrderId={inspectedOrder?.id ?? null}
                selectedPotentialTripId={selectedPotentialTripId}
                onSelectOrder={(id) => {
                  const found = orders.find((o) => o.id === id);
                  if (found) {
                    selectOrderForInspection(found);
                  }
                }}
                onSelectPotentialTrip={(trip) =>
                  setSelectedPotentialTripId(trip.id)
                }
              />

              {/* Potential Trips Cards */}
              {filteredPotentialTrips.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
                  لا توجد مشاوير مطابقة للتصنيف المحدد حالياً.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredPotentialTrips.map((trip) => {
                    const isBusy = busyPotentialTripId === trip.id;
                    const isSelected = selectedPotentialTripId === trip.id;
                    const serviceLabel =
                      SERVICE_OPTIONS.find((s) => s.id === trip.serviceType)
                        ?.label ?? trip.serviceType;
                    const vehicleLabel =
                      VEHICLE_OPTIONS.find((v) => v.id === trip.vehicleType)
                        ?.label ?? trip.vehicleType;
                    return (
                      <div
                        key={trip.id}
                        className={`bg-white rounded-xl border p-5 space-y-4 transition-colors ${
                          isSelected
                            ? 'border-violet-600 ring-1 ring-violet-200'
                            : 'border-slate-200'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${
                                  trip.kind === 'pending_order'
                                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                                    : trip.kind === 'store_dispatch'
                                      ? 'bg-teal-50 border-teal-200 text-teal-800'
                                      : 'bg-violet-50 border-violet-200 text-violet-800'
                                }`}
                              >
                                {trip.kind === 'pending_order'
                                  ? 'طلب معلق وارد'
                                  : trip.kind === 'store_dispatch'
                                    ? 'مشوار متجر مسجل'
                                    : 'مسار مقترح بنواكشوط'}
                              </span>
                              <span className="text-[11px] text-slate-500">
                                {serviceLabel} · {vehicleLabel}
                              </span>
                            </div>
                            <h3 className="text-base font-bold text-slate-900 truncate">
                              {trip.title}
                            </h3>
                            <p className="text-xs text-slate-600">
                              {trip.subtitle}
                            </p>
                          </div>

                          <div className="text-left shrink-0 tabular-nums">
                            <p className="text-base font-mono font-bold text-teal-800">
                              {trip.priceSar.toLocaleString('ar-MR')}{' '}
                              {CURRENCY_LABEL}
                            </p>
                            {trip.expectedCommissionSar > 0 && (
                              <p className="text-[11px] text-slate-500 font-mono">
                                عمولة الإدارة: {trip.expectedCommissionSar}{' '}
                                {CURRENCY_LABEL}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 text-xs text-slate-700 space-y-1.5">
                          <p className="truncate">
                            <strong className="text-teal-800">نقطة الاستلام:</strong>{' '}
                            {trip.pickupAddress}
                          </p>
                          <p className="truncate">
                            <strong className="text-slate-900">وجهة التسليم:</strong>{' '}
                            {trip.dropoffAddress}
                          </p>
                          {trip.packageNotes && (
                            <p className="text-slate-500 truncate">
                              <strong>ملاحظة:</strong> {trip.packageNotes}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 tabular-nums">
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-slate-400" />
                            <span>
                              {trip.distanceKm} كم · ~{trip.estimatedMinutes}{' '}
                              دقيقة
                            </span>
                          </span>
                          <span className="font-medium text-slate-800">
                            {trip.nearestCourier
                              ? `أقرب كابتن متاح: ${trip.nearestCourier.courier.name} (${trip.nearestCourier.distanceToPickupKm} كم)`
                              : 'لا يوجد كابتن متصل قرب النقطة'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
                          <button
                            type="button"
                            disabled={isBusy || !trip.nearestCourier}
                            onClick={() =>
                              void handleDispatchPotentialToNearest(trip)
                            }
                            className="px-3.5 py-2 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>
                              {trip.nearestCourier
                                ? `توجيه لـ ${trip.nearestCourier.courier.name.split(' ')[0]}`
                                : 'لا يوجد كابتن'}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleBroadcastPotentialTrip(trip)
                            }
                            className="px-3.5 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg cursor-pointer"
                          >
                            طرح لجميع الكباتن
                          </button>

                          {trip.order ? (
                            <button
                              type="button"
                              onClick={() => {
                                selectOrderForInspection(trip.order!);
                                setActiveTab('orders');
                              }}
                              className="px-3 py-2 border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
                            >
                              إدارة الطلب
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleCustomizePotentialTrip(trip)}
                              className="px-3 py-2 border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
                            >
                              تعديل قبل الإرسال
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setSelectedPotentialTripId(trip.id)}
                            className="px-3 py-2 border border-violet-200 bg-violet-50 hover:bg-violet-100 text-violet-800 text-xs font-semibold rounded-lg cursor-pointer"
                          >
                            معاينة المسار
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ORDERS MANAGEMENT TAB */}
          {activeTab === 'orders' && (
            <div className="space-y-6">
              {/* Admin Create Order / Dispatch Trip Form */}
              {showCreateOrderForm && (
                <form
                  onSubmit={handleAdminCreateOrderSubmit}
                  className="bg-white border border-teal-200 rounded-xl p-5 sm:p-6 space-y-5"
                >
                  <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        إضافة رحلة أو طلب توصيل جديد للكباتن
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        يصل الطلب فوراً إلى قائمة الرحلات الواردة في تطبيق الكابتن للقبول أو الرفض.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowCreateOrderForm(false)}
                      className="text-xs text-slate-600 hover:text-slate-900 underline cursor-pointer"
                    >
                      إلغاء
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-slate-700">
                        اسم العميل / المستلم
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={80}
                        value={newCustomerName}
                        onChange={(e) => setNewCustomerName(e.target.value)}
                        placeholder="مثال: سيدي محمد"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-teal-700"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-slate-700">
                        رقم هاتف العميل
                      </label>
                      <input
                        type="tel"
                        dir="ltr"
                        required
                        minLength={6}
                        maxLength={25}
                        value={newCustomerPhone}
                        onChange={(e) => setNewCustomerPhone(e.target.value)}
                        placeholder="22123456"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono focus:outline-none focus:border-teal-700"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-slate-700">
                        نوع الخدمة
                      </label>
                      <select
                        value={newServiceType}
                        onChange={(e) =>
                          setNewServiceType(e.target.value as ServiceType)
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:border-teal-700"
                      >
                        {SERVICE_OPTIONS.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-slate-700">
                        فئة المركبة المطلوبة
                      </label>
                      <select
                        value={newVehicleType}
                        onChange={(e) =>
                          setNewVehicleType(e.target.value as VehicleType)
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:border-teal-700"
                      >
                        {VEHICLE_OPTIONS.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <NouakchottPlaceInput
                        id="admin-order-pickup"
                        label="نقطة الاستلام في نواكشوط"
                        valueLabel={newPickupAddress}
                        suggestedPlaces={nouakchottPlaces}
                        onSelectLocation={(p) => {
                          setNewPickupAddress(p.name);
                          setNewPickupLat(p.lat);
                          setNewPickupLng(p.lng);
                        }}
                        placeholder="ابحث عن حي أو معلم للاستلام"
                      />
                    </div>

                    <div>
                      <NouakchottPlaceInput
                        id="admin-order-dropoff"
                        label="نقطة التسليم في نواكشوط"
                        valueLabel={newDropoffAddress}
                        suggestedPlaces={nouakchottPlaces}
                        onSelectLocation={(p) => {
                          setNewDropoffAddress(p.name);
                          setNewDropoffLat(p.lat);
                          setNewDropoffLng(p.lng);
                        }}
                        placeholder="ابحث عن حي أو معلم للتسليم"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-slate-700">
                        إرسال إلى الكابتن
                      </label>
                      <select
                        value={newCourierId}
                        onChange={(e) => setNewCourierId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:border-teal-700"
                      >
                        <option value="unassigned">
                          إرسال لجميع الكباتن (رحلات واردة للقبول أو الرفض)
                        </option>
                        {couriers.map((c) => (
                          <option
                            key={c.id}
                            value={c.id}
                            disabled={Boolean(c.isSuspended)}
                          >
                            [{captainCodeMap[c.id]}] {c.name} ({c.vehicleLabel})
                            {c.isSuspended ? ' — معلق إدارياً' : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-slate-700">
                        طريقة الدفع
                      </label>
                      <select
                        value={newPaymentMethod}
                        onChange={(e) =>
                          setNewPaymentMethod(e.target.value as PaymentMethod)
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:border-teal-700"
                      >
                        <option value="cod">تحصيل نقدي عند التسليم</option>
                        <option value="card">مدفوع مسبقاً</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-slate-700">
                        ملاحظات الشحنة (اختياري)
                      </label>
                      <input
                        type="text"
                        maxLength={300}
                        value={newPackageNotes}
                        onChange={(e) => setNewPackageNotes(e.target.value)}
                        placeholder="تفاصيل الطرد أو تعليمات الاستلام"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-teal-700"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                    <span className="text-xs text-slate-600 tabular-nums">
                      التكلفة المقدرة:{' '}
                      <strong className="text-teal-800 font-mono">
                        {
                          calculateDeliveryQuote(
                            { lat: newPickupLat, lng: newPickupLng },
                            { lat: newDropoffLat, lng: newDropoffLng },
                            newServiceType,
                            newVehicleType,
                            pricingConfig
                          ).priceSar
                        }{' '}
                        {CURRENCY_LABEL}
                      </strong>
                    </span>

                    <button
                      type="submit"
                      disabled={busyAction}
                      className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                    >
                      {busyAction
                        ? 'جاري إرسال الرحلة...'
                        : 'إرسال الرحلة للكباتن الآن'}
                    </button>
                  </div>
                </form>
              )}

              {/* Filter & Search Toolbar */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
                    {(
                      [
                        { id: 'all', label: 'الكل' },
                        { id: 'pending', label: 'قيد التأكيد' },
                        { id: 'picked_up', label: 'تم الاستلام' },
                        { id: 'in_transit', label: 'في الطريق' },
                        { id: 'delivered', label: 'تم التوصيل' },
                        { id: 'cancelled', label: 'ملغي' },
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setOrderStatusFilter(st.id)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          orderStatusFilter === st.id
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>

                  {!showCreateOrderForm && (
                    <button
                      type="button"
                      onClick={() => setShowCreateOrderForm(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة رحلة جديدة</span>
                    </button>
                  )}
                </div>

                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="بحث برقم التتبع، معرف الكابتن، العميل..."
                    className="w-full pr-9 pl-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-teal-700"
                  />
                </div>
              </div>

              {/* Quick Dispatch & Auto-Complete Bar by Captain Code */}
              <div className="bg-slate-900 text-white rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 min-w-0">
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="w-9 h-9 rounded-lg bg-teal-500/20 text-teal-300 flex items-center justify-center">
                      <Hash className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-white">
                        توجيه وإنهاء سريع بمعرف الكابتن
                      </p>
                      <p className="text-[11px] text-slate-300">
                        <span className="font-mono text-teal-300">V</span> سيارة ·{' '}
                        <span className="font-mono text-amber-300">M</span> دراجة + 4 أرقام
                      </p>
                    </div>
                  </div>

                  <div className="relative w-full sm:w-44 shrink-0">
                    <input
                      type="text"
                      dir="ltr"
                      maxLength={8}
                      value={quickCodeInput}
                      onChange={(e) => setQuickCodeInput(e.target.value)}
                      placeholder="V1042 / M2087"
                      aria-label="معرف الكابتن للتوجيه والإنهاء السريع"
                      className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm font-mono font-bold tracking-wider text-white placeholder:text-slate-500 text-center uppercase focus:outline-none focus:border-teal-400"
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    {quickMatchedCourier ? (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                        <span className="font-bold text-white truncate">
                          {quickMatchedCourier.name}
                        </span>
                        <span className="font-mono text-[11px] text-teal-300 bg-slate-800 border border-slate-700 px-1.5 py-0.5 rounded">
                          {captainCodeMap[quickMatchedCourier.id]}
                        </span>
                        <span
                          className={`font-semibold ${
                            quickMatchedCourier.isSuspended
                              ? 'text-rose-300'
                              : quickMatchedCourier.isAvailable
                                ? 'text-emerald-300'
                                : 'text-amber-300'
                          }`}
                        >
                          {quickMatchedCourier.isSuspended
                            ? 'معلق إدارياً'
                            : quickMatchedCourier.isAvailable
                              ? 'متاح'
                              : 'مشغول'}
                        </span>
                        <span className="text-slate-300 font-mono tabular-nums">
                          المحفظة:{' '}
                          {(
                            walletsMap[quickMatchedCourier.id]?.balance ?? 0
                          ).toLocaleString('ar-MR')}{' '}
                          {CURRENCY_LABEL}
                        </span>
                        <span className="text-slate-300 tabular-nums">
                          مشاوير نشطة: {quickMatchedActiveOrders.length}
                        </span>
                      </div>
                    ) : normalizedQuickCode.length > 0 ? (
                      <p className="text-xs text-amber-300">
                        لا يوجد كابتن مطابق للمعرف{' '}
                        <span className="font-mono" dir="ltr">
                          {normalizedQuickCode}
                        </span>
                      </p>
                    ) : (
                      <p className="text-xs text-slate-400">
                        أدخل معرف الكابتن لتوجيه الطلب المحدد أو إنهاء مشواره تلقائياً.
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={
                      busyAction || !quickMatchedCourier || !inspectedOrder
                    }
                    onClick={handleQuickDispatchByCode}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>توجيه المشوار إليه</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyAction || !quickMatchedCourier}
                    onClick={handleQuickFinishByCode}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>إنهاء عليه تلقائياً</span>
                  </button>
                </div>
              </div>

              {/* Orders Data Table */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                {isLoadingOrders ? (
                  <div className="p-6 space-y-3">
                    {[1, 2, 3, 4].map((i) => (
                      <div
                        key={i}
                        className="h-11 bg-slate-100 rounded animate-pulse"
                      />
                    ))}
                  </div>
                ) : filteredOrders.length === 0 ? (
                  <div className="p-10 text-center text-sm text-slate-600">
                    لا توجد طلبات مطابقة لمعايير البحث الحالية.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-right text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                        <tr>
                          <th className="py-3 px-4 font-semibold">
                            رقم التتبع
                          </th>
                          <th className="py-3 px-4 font-semibold">العميل</th>
                          <th className="py-3 px-4 font-semibold">الهاتف</th>
                          <th className="py-3 px-4 font-semibold">
                            المسار في نواكشوط
                          </th>
                          <th className="py-3 px-4 font-semibold">
                            المندوب المعين
                          </th>
                          <th className="py-3 px-4 font-semibold">التقدم</th>
                          <th className="py-3 px-4 font-semibold">الرسوم</th>
                          <th className="py-3 px-4 font-semibold">الحالة</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {filteredOrders.map((ord) => {
                          const isSelected = inspectedOrder?.id === ord.id;
                          return (
                            <tr
                              key={ord.id}
                              onClick={() => selectOrderForInspection(ord)}
                              className={`cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-teal-50/70'
                                  : 'hover:bg-slate-50'
                              }`}
                            >
                              <td className="py-3 px-4 font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                                {ord.trackingCode}
                              </td>
                              <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                                {ord.customerName}
                              </td>
                              <td
                                className="py-3 px-4 font-mono text-slate-600 tabular-nums whitespace-nowrap text-right"
                                dir="ltr"
                              >
                                {ord.customerPhone}
                              </td>
                              <td className="py-3 px-4 text-slate-700 max-w-[230px] truncate">
                                {ord.pickupAddress} ← {ord.dropoffAddress}
                              </td>
                              <td className="py-3 px-4 text-slate-800 whitespace-nowrap">
                                <div className="flex items-center gap-1.5">
                                  {captainCodeMap[ord.courierId] && (
                                    <span
                                      className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 tabular-nums"
                                      dir="ltr"
                                    >
                                      {captainCodeMap[ord.courierId]}
                                    </span>
                                  )}
                                  <span>{ord.courierName}</span>
                                </div>
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <div className="flex items-center gap-2">
                                  <div className="w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                    <div
                                      className={`h-full rounded-full ${STATUS_BAR_COLORS[ord.status]}`}
                                      style={{ width: `${ord.routeProgress}%` }}
                                    />
                                  </div>
                                  <span className="font-mono text-slate-600 tabular-nums">
                                    {ord.routeProgress}٪
                                  </span>
                                </div>
                              </td>
                              <td className="py-3 px-4 font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                                {ord.priceSar} {CURRENCY_LABEL}
                              </td>
                              <td
                                className={`py-3 px-4 whitespace-nowrap font-semibold ${STATUS_TEXT_COLORS[ord.status]}`}
                              >
                                {ORDER_STATUS_META[ord.status].label}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Order Dispatch Inspector & Live Route */}
              {inspectedOrder && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <form
                    onSubmit={handleSaveOrderDispatch}
                    className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5"
                  >
                    <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
                      <div>
                        <p className="text-xs font-mono text-slate-500 tabular-nums">
                          {inspectedOrder.trackingCode}
                        </p>
                        <h3 className="text-base font-bold text-slate-900 mt-0.5">
                          توجيه وتحديث الطلب
                        </h3>
                      </div>
                      <span className="text-sm font-mono font-bold text-teal-800 tabular-nums">
                        {inspectedOrder.priceSar} {CURRENCY_LABEL}
                      </span>
                    </div>

                    {/* Visual Stage Progress Stepper */}
                    {activeDraftStatus !== 'cancelled' && (
                      <div className="grid grid-cols-4 gap-2">
                        {ORDER_PIPELINE_STEPPER.map((st, idx) => {
                          const stepIdx =
                            ORDER_STATUS_META[activeDraftStatus].stepIndex;
                          const reached = stepIdx >= idx;
                          return (
                            <button
                              key={st.status}
                              type="button"
                              onClick={() => {
                                setDraftStatus(st.status);
                                setDraftProgress(
                                  DEFAULT_PROGRESS_FOR_STATUS[st.status]
                                );
                              }}
                              className="text-right space-y-1.5 cursor-pointer group"
                            >
                              <div
                                className={`h-1.5 rounded-full transition-colors ${
                                  reached
                                    ? 'bg-teal-700'
                                    : 'bg-slate-200 group-hover:bg-slate-300'
                                }`}
                              />
                              <p
                                className={`text-[11px] font-medium truncate ${
                                  reached ? 'text-slate-900' : 'text-slate-400'
                                }`}
                              >
                                {st.label}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="divide-y divide-slate-100 text-xs text-slate-600">
                      <div className="py-2 flex items-center justify-between gap-3">
                        <span className="text-slate-500">العميل</span>
                        <span className="font-semibold text-slate-900">
                          {inspectedOrder.customerName}
                        </span>
                      </div>
                      <div className="py-2 flex items-center justify-between gap-3">
                        <span className="text-slate-500">الهاتف</span>
                        <span
                          className="font-mono font-semibold text-slate-900 tabular-nums"
                          dir="ltr"
                        >
                          {inspectedOrder.customerPhone}
                        </span>
                      </div>
                      <div className="py-2 flex items-center justify-between gap-3">
                        <span className="text-slate-500">الخدمة والمركبة</span>
                        <span className="font-medium text-slate-900">
                          {SERVICE_OPTIONS.find(
                            (s) => s.id === inspectedOrder.serviceType
                          )?.label ?? inspectedOrder.serviceType}{' '}
                          ·{' '}
                          {VEHICLE_OPTIONS.find(
                            (v) => v.id === inspectedOrder.vehicleType
                          )?.label ?? inspectedOrder.vehicleType}
                        </span>
                      </div>
                      <div className="py-2 space-y-1">
                        <span className="text-slate-500 block">من</span>
                        <span className="font-medium text-slate-900 block">
                          {inspectedOrder.pickupAddress}
                        </span>
                      </div>
                      <div className="py-2 space-y-1">
                        <span className="text-slate-500 block">إلى</span>
                        <span className="font-medium text-slate-900 block">
                          {inspectedOrder.dropoffAddress}
                        </span>
                      </div>
                      <div className="py-2 flex items-center justify-between gap-3">
                        <span className="text-slate-500">الدفع</span>
                        <span className="font-medium text-slate-900">
                          {inspectedOrder.paymentMethod === 'cod'
                            ? 'الدفع عند الاستلام'
                            : 'بنكيلي / سداد'}
                        </span>
                      </div>
                      {inspectedOrder.packageNotes && (
                        <div className="py-2 space-y-1">
                          <span className="text-slate-500 block">ملاحظات</span>
                          <span className="text-slate-800 block">
                            {inspectedOrder.packageNotes}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="space-y-3 pt-4 border-t border-slate-200">
                      <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 space-y-2">
                        <label
                          htmlFor="inspector-quick-captain-code"
                          className="block text-[11px] font-bold text-slate-800"
                        >
                          توجيه / إنهاء سريع بمعرف الكابتن (V أو M + 4 أرقام)
                        </label>
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            id="inspector-quick-captain-code"
                            type="text"
                            dir="ltr"
                            maxLength={8}
                            value={quickCodeInput}
                            onChange={(e) => setQuickCodeInput(e.target.value)}
                            placeholder="V1042"
                            className="w-28 px-2.5 py-1.5 text-xs font-mono font-bold text-center uppercase rounded-md border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-teal-700"
                          />
                          <button
                            type="button"
                            disabled={busyAction || !quickMatchedCourier}
                            onClick={handleQuickDispatchByCode}
                            className="px-3 py-1.5 rounded-md bg-teal-700 hover:bg-teal-800 disabled:opacity-45 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                          >
                            توجيه
                          </button>
                          <button
                            type="button"
                            disabled={busyAction || !quickMatchedCourier}
                            onClick={handleQuickFinishByCode}
                            className="px-3 py-1.5 rounded-md bg-emerald-700 hover:bg-emerald-800 disabled:opacity-45 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                          >
                            إنهاء عليه تلقائياً
                          </button>
                        </div>
                        {quickMatchedCourier && (
                          <p className="text-[11px] text-slate-700">
                            مطابق:{' '}
                            <strong className="text-slate-900">
                              {quickMatchedCourier.name}
                            </strong>{' '}
                            <span className="font-mono text-teal-800">
                              ({captainCodeMap[quickMatchedCourier.id]})
                            </span>
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="admin-assign-courier"
                          className="block text-xs font-semibold text-slate-800 mb-1"
                        >
                          تعيين / تغيير المندوب
                        </label>
                        <select
                          id="admin-assign-courier"
                          value={activeDraftCourierId}
                          onChange={(e) => setDraftCourierId(e.target.value)}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-teal-700"
                        >
                          {couriers.map((c) => (
                            <option
                              key={c.id}
                              value={c.id}
                              disabled={
                                Boolean(c.isSuspended) &&
                                c.id !== inspectedOrder.courierId
                              }
                            >
                              [{captainCodeMap[c.id]}] {c.name} — {c.cityArea} (
                              {c.isSuspended
                                ? 'معلق إدارياً'
                                : c.isAvailable
                                  ? 'متاح'
                                  : 'مشغول'}
                              )
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="admin-order-status"
                          className="block text-xs font-semibold text-slate-800 mb-1"
                        >
                          حالة الطلب
                        </label>
                        <select
                          id="admin-order-status"
                          value={activeDraftStatus}
                          onChange={(e) => {
                            const nextSt = e.target.value as OrderStatus;
                            setDraftStatus(nextSt);
                            setDraftProgress(DEFAULT_PROGRESS_FOR_STATUS[nextSt]);
                          }}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-teal-700"
                        >
                          <option value="pending">قيد التأكيد</option>
                          <option value="picked_up">تم الاستلام من المرسل</option>
                          <option value="in_transit">في الطريق إليك</option>
                          <option value="delivered">تم التوصيل بنجاح</option>
                          <option value="cancelled">ملغي</option>
                        </select>
                      </div>

                      <div>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <label
                            htmlFor="admin-route-progress"
                            className="font-semibold text-slate-800"
                          >
                            نسبة التقدم على المسار
                          </label>
                          <span className="font-mono font-bold text-teal-700 tabular-nums">
                            {activeDraftProgress}٪
                          </span>
                        </div>
                        <input
                          id="admin-route-progress"
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={activeDraftProgress}
                          onChange={(e) =>
                            setDraftProgress(Number(e.target.value))
                          }
                          className="w-full accent-teal-700 cursor-pointer"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200">
                      <button
                        type="submit"
                        disabled={busyAction}
                        className="px-5 py-2.5 bg-teal-700 text-white text-xs font-semibold rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
                      >
                        {busyAction ? 'جاري الحفظ...' : 'حفظ التغييرات'}
                      </button>

                      {isAdmin &&
                        (confirmDeleteOrderId === inspectedOrder.id ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() =>
                                void handleDeleteOrder(inspectedOrder.id)
                              }
                              className="px-3 py-2 bg-red-600 text-white text-xs font-semibold rounded-lg hover:bg-red-700 cursor-pointer"
                            >
                              تأكيد الحذف
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteOrderId(null)}
                              className="px-2.5 py-2 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                            >
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDeleteOrderId(inspectedOrder.id)
                            }
                            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>حذف الطلب</span>
                          </button>
                        ))}
                    </div>
                  </form>

                  <div className="lg:col-span-7">
                    <LiveDeliveryMap
                      pickup={{
                        lat: inspectedOrder.pickupLat,
                        lng: inspectedOrder.pickupLng,
                      }}
                      pickupLabel={inspectedOrder.pickupAddress}
                      dropoff={{
                        lat: inspectedOrder.dropoffLat,
                        lng: inspectedOrder.dropoffLng,
                      }}
                      dropoffLabel={inspectedOrder.dropoffAddress}
                      courierName={inspectedOrder.courierName}
                      vehicleType={inspectedOrder.vehicleType}
                      status={inspectedOrder.status}
                      routeProgress={inspectedOrder.routeProgress}
                      trackingCode={inspectedOrder.trackingCode}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* COURIERS FLEET & WALLETS TAB */}
          {activeTab === 'couriers' && (
            <div className="space-y-6">
              {/* Platform Commission Rate & Fleet Wallet Totals (Super Admin Only) */}
              {isAdmin && (
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-lg bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center shrink-0">
                        <Wallet className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="text-sm font-bold text-slate-900">
                          إعدادات عمولة الإدارة ومحافظ الكباتن
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          حدد نسبة العمولة المقتطعة تلقائياً عند إتمام كل رحلة، أو اشحن واقتطع من محفظة كل كابتن أدناه
                        </p>
                      </div>
                    </div>

                    <form
                      onSubmit={handleSaveCommissionRate}
                      className="flex flex-wrap items-end gap-2.5"
                    >
                      <div>
                        <label
                          htmlFor="admin-commission-rate"
                          className="block text-[11px] font-semibold text-slate-700 mb-1"
                        >
                          نسبة العمولة المقتطعة (%)
                        </label>
                        <input
                          id="admin-commission-rate"
                          type="number"
                          min={0}
                          max={VALIDATION_LIMITS.maxCommissionRatePercent}
                          step={0.5}
                          dir="ltr"
                          value={commissionDraft}
                          onChange={(e) => setCommissionDraft(e.target.value)}
                          className="w-28 px-3 py-2 text-xs font-mono font-bold text-slate-900 rounded-lg border border-slate-300 bg-white focus:outline-none focus:border-teal-700 tabular-nums"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={busyAction}
                        className="px-4 py-2 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                      >
                        حفظ العمولة
                      </button>
                    </form>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100 text-xs tabular-nums">
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <span className="text-slate-500 block">
                        إجمالي أرصدة المحافظ الحالية
                      </span>
                      <strong className="text-base font-mono font-bold text-slate-900 mt-0.5 block">
                        {walletTotals.totalBalance.toLocaleString('ar-MR')}{' '}
                        {CURRENCY_LABEL}
                      </strong>
                    </div>
                    <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200">
                      <span className="text-emerald-800 block">
                        إجمالي مبالغ الشحن المسمّعة
                      </span>
                      <strong className="text-base font-mono font-bold text-emerald-900 mt-0.5 block">
                        +{walletTotals.totalRecharged.toLocaleString('ar-MR')}{' '}
                        {CURRENCY_LABEL}
                      </strong>
                    </div>
                    <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200">
                      <span className="text-amber-900 block">
                        إجمالي العمولات المقتطعة
                      </span>
                      <strong className="text-base font-mono font-bold text-amber-950 mt-0.5 block">
                        -{walletTotals.totalCommissions.toLocaleString('ar-MR')}{' '}
                        {CURRENCY_LABEL}
                      </strong>
                    </div>
                  </div>
                </div>
              )}

              {isAdmin && showCourierForm && (
                <form
                  onSubmit={handleCourierFormSubmit}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
                >
                  <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-3">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        {editingCourierId
                          ? 'تعديل بيانات تسجيل المندوب'
                          : 'تسجيل مندوب جديد في أسطول نواكشوط'}
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        يتم حفظ رقم الهاتف ولوحة السيارة والرقم الوطني في سجل الإدارة المحمي فقط
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowCourierForm(false)}
                      className="text-xs text-slate-500 hover:text-slate-900 underline cursor-pointer"
                    >
                      إلغاء
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1">
                        الاسم الكامل للمندوب
                      </label>
                      <input
                        type="text"
                        required
                        minLength={VALIDATION_LIMITS.customerNameMin}
                        maxLength={VALIDATION_LIMITS.customerNameMax}
                        value={courierName}
                        onChange={(e) => setCourierName(e.target.value)}
                        placeholder="مثلاً: محمد ولد بوبكر"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-teal-700"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1">
                        رقم الهاتف
                      </label>
                      <input
                        type="tel"
                        required
                        dir="ltr"
                        minLength={VALIDATION_LIMITS.courierPhoneMin}
                        maxLength={VALIDATION_LIMITS.courierPhoneMax}
                        value={courierPhone}
                        onChange={(e) => setCourierPhone(e.target.value)}
                        placeholder="22123456"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 text-right font-mono tabular-nums focus:outline-none focus:border-teal-700"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1">
                        الرقم الوطني
                      </label>
                      <input
                        type="text"
                        required
                        dir="ltr"
                        minLength={VALIDATION_LIMITS.nationalIdMin}
                        maxLength={VALIDATION_LIMITS.nationalIdMax}
                        value={courierNationalId}
                        onChange={(e) => setCourierNationalId(e.target.value)}
                        placeholder="1234567890"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 text-right font-mono tabular-nums focus:outline-none focus:border-teal-700"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1">
                        فئة المركبة
                      </label>
                      <select
                        value={courierVehicleType}
                        onChange={(e) => {
                          const nextType = e.target.value as VehicleType;
                          setCourierVehicleType(nextType);
                          const neededPrefix = getCaptainCodePrefix(nextType);
                          const currentNorm = normalizeCaptainCode(courierCode);
                          if (!currentNorm.startsWith(neededPrefix)) {
                            const otherCodes = Object.entries(captainCodeMap)
                              .filter(([id]) => id !== editingCourierId)
                              .map(([, code]) => code);
                            setCourierCode(
                              generateUniqueCaptainCode(nextType, otherCodes)
                            );
                          }
                        }}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-teal-700"
                      >
                        <option value="sedan">سيارة خاصة (V)</option>
                        <option value="motorcycle">دراجة نارية (M)</option>
                        <option value="van">فان تجاري (V)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1">
                        معرف الكابتن ({getCaptainCodePrefix(courierVehicleType)} + 4 أرقام)
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          dir="ltr"
                          maxLength={5}
                          value={courierCode}
                          onChange={(e) =>
                            setCourierCode(normalizeCaptainCode(e.target.value))
                          }
                          placeholder={
                            courierVehicleType === 'motorcycle' ? 'M2087' : 'V1042'
                          }
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 font-mono font-bold tracking-wider uppercase text-center focus:outline-none focus:border-teal-700"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const otherCodes = Object.entries(captainCodeMap)
                              .filter(([id]) => id !== editingCourierId)
                              .map(([, code]) => code);
                            setCourierCode(
                              generateUniqueCaptainCode(
                                courierVehicleType,
                                otherCodes
                              )
                            );
                          }}
                          title="توليد معرف جديد"
                          aria-label="توليد معرف جديد"
                          className="shrink-0 p-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer transition-colors"
                        >
                          <RefreshCw className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1">
                        نوع وطراز السيارة
                      </label>
                      <input
                        type="text"
                        required
                        minLength={VALIDATION_LIMITS.vehicleModelMin}
                        maxLength={VALIDATION_LIMITS.vehicleModelMax}
                        value={courierVehicleModel}
                        onChange={(e) => setCourierVehicleModel(e.target.value)}
                        placeholder="مثلاً: تويوتا يارس 2022"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-teal-700"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1">
                        رقم لوحة السيارة
                      </label>
                      <input
                        type="text"
                        required
                        dir="ltr"
                        minLength={VALIDATION_LIMITS.plateNumberMin}
                        maxLength={VALIDATION_LIMITS.plateNumberMax}
                        value={courierPlateNumber}
                        onChange={(e) => setCourierPlateNumber(e.target.value)}
                        placeholder="4582 AA 00"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 text-right font-mono tabular-nums uppercase focus:outline-none focus:border-teal-700"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1">
                        مقاطعات التغطية في نواكشوط
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={80}
                        value={courierCityArea}
                        onChange={(e) => setCourierCityArea(e.target.value)}
                        placeholder="مثلاً: تفرغ زينة ولكصر"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-teal-700"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-800 mb-1">
                        التخصص ومجال العمل
                      </label>
                      <input
                        type="text"
                        maxLength={200}
                        value={courierSpecialty}
                        onChange={(e) => setCourierSpecialty(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-teal-700"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-200">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={courierAvailable}
                        onChange={(e) => setCourierAvailable(e.target.checked)}
                        className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                      />
                      <span>متاح حالياً لاستلام الطلبات الجديدة</span>
                    </label>

                    <button
                      type="submit"
                      disabled={busyAction}
                      className="px-5 py-2.5 bg-teal-700 text-white text-xs font-semibold rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      {busyAction ? 'جاري الحفظ...' : 'حفظ بيانات المندوب'}
                    </button>
                  </div>
                </form>
              )}

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      سجل المندوبين والمحافظ ({filteredCouriers.length} من {couriers.length})
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      اضغط على أي كابتن لعرض التفاصيل الكاملة وإدارة الحالة والمحفظة
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                      {(
                        [
                          { id: 'all', label: `الكل (${couriers.length})` },
                          {
                            id: 'active',
                            label: `النشطون (${couriers.length - suspendedCouriersCount})`,
                          },
                          {
                            id: 'suspended',
                            label: `المعلقون (${suspendedCouriersCount})`,
                          },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setCourierStatusFilter(tab.id)}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                            courierStatusFilter === tab.id
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    {isAdmin && (
                      <button
                        type="button"
                        onClick={openNewCourierForm}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>تسجيل مندوب جديد</span>
                      </button>
                    )}
                  </div>
                </div>

                {filteredCouriers.length === 0 ? (
                  <div className="p-10 text-center text-sm text-slate-600">
                    لا يوجد كباتن مطابقون للتصفية الحالية.
                  </div>
                ) : (
                <div className="divide-y divide-slate-200">
                  <div className="hidden sm:grid sm:grid-cols-12 items-center gap-4 px-5 py-2.5 bg-slate-50 text-[11px] font-bold text-slate-500">
                    <div className="col-span-5">الكابتن</div>
                    <div className="col-span-3">المعرف</div>
                    <div className="col-span-3">رقم الهاتف</div>
                    <div className="col-span-1 text-left">التفاصيل</div>
                  </div>
                  {filteredCouriers.map((courier) => {
                    const priv = courierPrivateMap[courier.id];
                    const wallet = walletsMap[courier.id];
                    const balance = wallet?.balance ?? 0;
                    const recharged = wallet?.totalRecharged ?? 0;
                    const deducted = wallet?.totalCommissionDeducted ?? 0;
                    const isWalletBusy = walletBusyCourierId === courier.id;
                    const isSuspended = Boolean(courier.isSuspended);
                    const isSuspendingThis = suspendingCourierId === courier.id;
                    const isExpanded = expandedCourierId === courier.id;
                    const captainCode = captainCodeMap[courier.id];

                    return (
                      <div key={courier.id} className="transition-colors">
                        <div
                          role="button"
                          tabIndex={0}
                          aria-expanded={isExpanded}
                          onClick={() =>
                            setExpandedCourierId((curr) =>
                              curr === courier.id ? null : courier.id
                            )
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setExpandedCourierId((curr) =>
                                curr === courier.id ? null : courier.id
                              );
                            }
                          }}
                          className={`grid grid-cols-[auto_1fr_auto] sm:grid-cols-12 items-center gap-3 sm:gap-4 px-4 sm:px-5 py-3.5 cursor-pointer transition-colors ${
                            isExpanded
                              ? 'bg-teal-50/50'
                              : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="col-span-2 sm:col-span-5 flex items-center gap-3 min-w-0">
                            <ResilientImage
                              src={courier.avatarUrl}
                              alt={courier.name}
                              fallbackType="courier"
                              fallbackLabel={courier.name}
                              className="w-11 h-11 rounded-xl object-cover bg-slate-100 shrink-0 border border-slate-200"
                            />
                            <div className="min-w-0 flex-1">
                              <h3 className="text-sm font-bold text-slate-900 truncate">
                                {courier.name}
                              </h3>
                              <div className="flex flex-wrap items-center gap-2 mt-1 sm:hidden">
                                {captainCode && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleCopyCaptainCode(
                                        courier.id,
                                        captainCode
                                      );
                                    }}
                                    title="نسخ معرف الكابتن"
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white font-mono text-[11px] font-bold tracking-wider tabular-nums cursor-pointer transition-colors"
                                    dir="ltr"
                                  >
                                    <span>{captainCode}</span>
                                    {copiedCourierId === courier.id ? (
                                      <Check className="w-3 h-3 text-emerald-400" />
                                    ) : (
                                      <Copy className="w-3 h-3 text-slate-300" />
                                    )}
                                  </button>
                                )}
                                <span
                                  className="text-xs font-mono text-slate-600 tabular-nums"
                                  dir="ltr"
                                >
                                  {priv?.phone || 'غير مسجل'}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="hidden sm:flex sm:col-span-3 items-center">
                            {captainCode ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleCopyCaptainCode(courier.id, captainCode);
                                }}
                                title="نسخ معرف الكابتن"
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 text-white font-mono text-xs font-bold tracking-wider tabular-nums cursor-pointer transition-colors"
                                dir="ltr"
                              >
                                <span>{captainCode}</span>
                                {copiedCourierId === courier.id ? (
                                  <Check className="w-3 h-3 text-emerald-400" />
                                ) : (
                                  <Copy className="w-3 h-3 text-slate-300" />
                                )}
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                          </div>

                          <div className="hidden sm:flex sm:col-span-3 items-center">
                            <span
                              className={`text-xs font-mono tabular-nums ${
                                priv?.phone
                                  ? 'font-semibold text-slate-800'
                                  : 'text-slate-400'
                              }`}
                              dir="ltr"
                            >
                              {priv?.phone || 'غير مسجل'}
                            </span>
                          </div>

                          <div className="sm:col-span-1 flex items-center justify-end">
                            <span
                              className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border transition-all ${
                                isExpanded
                                  ? 'bg-teal-700 border-teal-700 text-white rotate-180'
                                  : 'bg-white border-slate-200 text-slate-500'
                              }`}
                              aria-hidden="true"
                            >
                              <ChevronDown className="w-4 h-4" />
                            </span>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="border-t border-slate-200 bg-slate-50/75 px-4 sm:px-5 py-4 space-y-4">
                            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 text-xs">
                              <div className="rounded-lg bg-white border border-slate-200 px-3 py-2.5">
                                <span className="text-[11px] text-slate-500 block mb-0.5">
                                  الحالة
                                </span>
                                {isSuspended ? (
                                  <span className="inline-flex items-center gap-1 font-bold text-rose-800">
                                    <Ban className="w-3.5 h-3.5" />
                                    <span>معلق إدارياً</span>
                                  </span>
                                ) : (
                                  <span
                                    className={`font-bold ${
                                      courier.isAvailable
                                        ? 'text-emerald-700'
                                        : 'text-slate-600'
                                    }`}
                                  >
                                    {courier.isAvailable ? 'متاح الآن' : 'غير متاح'}
                                  </span>
                                )}
                              </div>

                              <div className="rounded-lg bg-white border border-slate-200 px-3 py-2.5">
                                <span className="text-[11px] text-slate-500 block mb-0.5">
                                  التقييم
                                </span>
                                <span className="inline-flex items-center gap-1 font-bold text-slate-900 tabular-nums">
                                  <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                                  {courier.liveRating.toFixed(1)}
                                </span>
                              </div>

                              <div className="rounded-lg bg-white border border-slate-200 px-3 py-2.5">
                                <span className="text-[11px] text-slate-500 block mb-0.5">
                                  الرحلات المكتملة
                                </span>
                                <span className="font-bold text-slate-900 tabular-nums">
                                  {courier.completedDeliveries.toLocaleString('ar-MR')} رحلة
                                </span>
                              </div>

                              <div className="rounded-lg bg-white border border-slate-200 px-3 py-2.5">
                                <span className="text-[11px] text-slate-500 block mb-0.5">
                                  مقاطعات التغطية
                                </span>
                                <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                                  <MapPin className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                                  <span className="truncate">{courier.cityArea}</span>
                                </span>
                              </div>

                              <div className="rounded-lg bg-white border border-slate-200 px-3 py-2.5">
                                <span className="text-[11px] text-slate-500 block mb-0.5">
                                  فئة المركبة
                                </span>
                                <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                                  <Truck className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                                  <span className="truncate">{courier.vehicleLabel}</span>
                                </span>
                              </div>

                              {priv && (
                                <>
                                  <div className="rounded-lg bg-white border border-slate-200 px-3 py-2.5">
                                    <span className="text-[11px] text-slate-500 block mb-0.5">
                                      نوع وطراز المركبة
                                    </span>
                                    <span className="font-semibold text-slate-900">
                                      {priv.vehicleModel}
                                    </span>
                                  </div>

                                  <div className="rounded-lg bg-white border border-slate-200 px-3 py-2.5">
                                    <span className="text-[11px] text-slate-500 block mb-0.5">
                                      رقم اللوحة
                                    </span>
                                    <span
                                      className="font-mono font-bold text-slate-900 tabular-nums inline-block"
                                      dir="ltr"
                                    >
                                      {priv.plateNumber}
                                    </span>
                                  </div>

                                  <div className="rounded-lg bg-white border border-slate-200 px-3 py-2.5">
                                    <span className="text-[11px] text-slate-500 block mb-0.5">
                                      الرقم الوطني
                                    </span>
                                    <span
                                      className="font-mono font-bold text-slate-900 tabular-nums inline-block"
                                      dir="ltr"
                                    >
                                      {priv.nationalId}
                                    </span>
                                  </div>
                                </>
                              )}
                            </div>

                            {isSuspended && courier.suspensionReason && (
                              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-800 font-medium">
                                سبب التعليق: {courier.suspensionReason}
                              </div>
                            )}

                            {!priv && isAdmin && (
                              <p className="text-xs text-amber-700 font-medium">
                                بانتظار تسجيل الهاتف ورقم اللوحة ونوع السيارة والرقم الوطني
                              </p>
                            )}

                            {isAdmin && (
                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                {isSuspended ? (
                                  <button
                                    type="button"
                                    disabled={busyAction}
                                    onClick={() =>
                                      void handleUnsuspendCourier(courier)
                                    }
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white transition-colors whitespace-nowrap cursor-pointer"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>رفع التعليق</span>
                                  </button>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busyAction}
                                      onClick={() =>
                                        void handleToggleCourierAvailability(courier)
                                      }
                                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                                        courier.isAvailable
                                          ? 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100'
                                          : 'border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                                      }`}
                                    >
                                      {courier.isAvailable
                                        ? 'إيقاف التوفر'
                                        : 'تفعيل التوفر'}
                                    </button>

                                    <button
                                      type="button"
                                      disabled={busyAction}
                                      onClick={() => {
                                        setSuspendingCourierId(
                                          isSuspendingThis ? null : courier.id
                                        );
                                        setSuspensionReasonDraft('');
                                      }}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100 transition-colors whitespace-nowrap cursor-pointer"
                                    >
                                      <Ban className="w-3.5 h-3.5" />
                                      <span>تعليق الكابتن</span>
                                    </button>
                                  </>
                                )}

                                <button
                                  type="button"
                                  onClick={() => openEditCourierForm(courier)}
                                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                                >
                                  {priv ? 'تعديل' : 'استكمال التسجيل'}
                                </button>

                                {confirmDeleteCourierId === courier.id ? (
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={busyAction}
                                      onClick={() =>
                                        void handleDeleteCourier(courier.id)
                                      }
                                      className="px-2.5 py-1.5 bg-red-600 text-white text-xs font-semibold rounded-lg hover:bg-red-700 cursor-pointer"
                                    >
                                      تأكيد
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteCourierId(null)}
                                      className="px-2 py-1.5 text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                                    >
                                      إلغاء
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmDeleteCourierId(courier.id)
                                    }
                                    aria-label={`حذف ${courier.name}`}
                                    className="p-1.5 text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            )}

                            {isSuspendingThis && !isSuspended && (
                              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 flex flex-col sm:flex-row sm:items-center gap-2.5">
                                <div className="flex-1 min-w-0">
                                  <input
                                    type="text"
                                    maxLength={VALIDATION_LIMITS.suspensionReasonMax}
                                    value={suspensionReasonDraft}
                                    onChange={(e) =>
                                      setSuspensionReasonDraft(e.target.value)
                                    }
                                    placeholder={`سبب تعليق ${courier.name} (اختياري، مثلاً: تأخر متكرر أو رصيد سالب)`}
                                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-rose-300 bg-white text-slate-900 focus:outline-none focus:border-rose-700"
                                  />
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    disabled={busyAction}
                                    onClick={() =>
                                      void handleConfirmSuspendCourier(courier)
                                    }
                                    className="px-3.5 py-1.5 bg-rose-700 hover:bg-rose-800 disabled:opacity-60 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
                                  >
                                    {busyAction
                                      ? 'جاري التعليق...'
                                      : 'تأكيد تعليق الكابتن'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSuspendingCourierId(null);
                                      setSuspensionReasonDraft('');
                                    }}
                                    className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                                  >
                                    إلغاء
                                  </button>
                                </div>
                              </div>
                            )}

                            {isAdmin && (
                              <div className="rounded-xl border border-slate-200 bg-white p-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
                                  <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                                    <Wallet className="w-4 h-4 text-teal-700" />
                                    <span>رصيد المحفظة:</span>
                                    <span
                                      className={`font-mono text-sm ${
                                        balance < 0 ? 'text-red-700' : 'text-teal-800'
                                      }`}
                                    >
                                      {balance.toLocaleString('ar-MR')} {CURRENCY_LABEL}
                                    </span>
                                  </span>
                                  <span className="text-slate-300" aria-hidden="true">
                                    ·
                                  </span>
                                  <span className="text-slate-600">
                                    الشحن:{' '}
                                    <strong className="font-mono text-emerald-700">
                                      +{recharged.toLocaleString('ar-MR')}
                                    </strong>
                                  </span>
                                  <span className="text-slate-300" aria-hidden="true">
                                    ·
                                  </span>
                                  <span className="text-slate-600">
                                    العمولات المقتطعة:{' '}
                                    <strong className="font-mono text-amber-800">
                                      -{deducted.toLocaleString('ar-MR')}
                                    </strong>
                                  </span>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  <input
                                    type="number"
                                    min={1}
                                    max={VALIDATION_LIMITS.walletMaxAmount}
                                    dir="ltr"
                                    value={walletAmountByCourier[courier.id] ?? ''}
                                    onChange={(e) =>
                                      setWalletAmountByCourier((prev) => ({
                                        ...prev,
                                        [courier.id]: e.target.value,
                                      }))
                                    }
                                    placeholder="المبلغ (أوقية)"
                                    aria-label={`مبلغ الشحن أو العمولة للكابتن ${courier.name}`}
                                    className="w-32 px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-teal-700 tabular-nums"
                                  />
                                  <input
                                    type="text"
                                    maxLength={VALIDATION_LIMITS.walletNoteMax}
                                    value={walletNoteByCourier[courier.id] ?? ''}
                                    onChange={(e) =>
                                      setWalletNoteByCourier((prev) => ({
                                        ...prev,
                                        [courier.id]: e.target.value,
                                      }))
                                    }
                                    placeholder="ملاحظة الشحن أو الاقتطاع (اختياري)"
                                    className="w-44 px-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-teal-700"
                                  />
                                  <button
                                    type="button"
                                    disabled={isWalletBusy}
                                    onClick={() =>
                                      void handleCourierWalletAction(courier, 'topup')
                                    }
                                    className="px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                                  >
                                    {isWalletBusy ? 'جاري التنفيذ...' : 'شحن الرصيد (+)'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isWalletBusy}
                                    onClick={() =>
                                      void handleCourierWalletAction(
                                        courier,
                                        'commission'
                                      )
                                    }
                                    className="px-3.5 py-1.5 bg-amber-50 hover:bg-amber-100 border border-amber-300 disabled:opacity-60 text-amber-900 text-xs font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                                  >
                                    اقتطاع عمولة (-)
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                )}
              </div>

              {/* Recent Wallet Recharge & Commission Ledger */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      سجل عمليات الشحن واقتطاع العمولات ({walletTransactions.length})
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      تسميع فوري لكل شحنة رصيد أو عمولة مقتطعة في محافظ الكباتن
                    </p>
                  </div>
                </div>

                {walletTransactions.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    لا توجد عمليات شحن أو عمولات مسجلة بعد. استخدم خانة الشحن بجانب أي كابتن للبدء.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {walletTransactions.slice(0, 20).map((tx) => {
                      const isTopup = tx.type === 'topup';
                      return (
                        <div
                          key={tx.id}
                          className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`font-bold ${
                                  isTopup ? 'text-emerald-700' : 'text-amber-800'
                                }`}
                              >
                                {isTopup ? 'شحن رصيد' : 'اقتطاع عمولة'}
                              </span>
                              <span className="text-slate-300" aria-hidden="true">
                                ·
                              </span>
                              <strong className="text-slate-900">
                                {tx.courierName}
                              </strong>
                              {tx.trackingCode && (
                                <span className="font-mono text-slate-500 tabular-nums">
                                  ({tx.trackingCode})
                                </span>
                              )}
                            </div>
                            <p className="text-slate-600 truncate">{tx.note}</p>
                          </div>

                          <div className="text-left shrink-0 space-y-0.5 tabular-nums">
                            <p
                              className={`text-sm font-mono font-bold ${
                                isTopup ? 'text-emerald-700' : 'text-red-700'
                              }`}
                            >
                              {isTopup ? '+' : '-'}
                              {tx.amount.toLocaleString('ar-MR')} {CURRENCY_LABEL}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              الرصيد بعد:{' '}
                              <span className="font-mono text-slate-800">
                                {tx.balanceAfter.toLocaleString('ar-MR')}
                              </span>
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* COMMERCIAL STORES TAB */}
          {activeTab === 'stores' && (
            <div className="space-y-6">
              {showStoreForm && (
                <form
                  onSubmit={handleSaveStoreForm}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-base font-bold text-slate-900">
                      {editingStoreId
                        ? 'تعديل بيانات المحل التجاري'
                        : 'تسجيل محل تجاري جديد'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setShowStoreForm(false)}
                      className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      إلغاء
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1">
                        اسم المحل
                      </label>
                      <input
                        type="text"
                        required
                        minLength={VALIDATION_LIMITS.storeNameMin}
                        maxLength={VALIDATION_LIMITS.storeNameMax}
                        value={storeName}
                        onChange={(e) => setStoreName(e.target.value)}
                        placeholder="مثلاً: متجر الواحة"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-teal-700"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1">
                        رقم الهاتف
                      </label>
                      <input
                        type="tel"
                        required
                        dir="ltr"
                        minLength={VALIDATION_LIMITS.storePhoneMin}
                        maxLength={VALIDATION_LIMITS.storePhoneMax}
                        value={storePhone}
                        onChange={(e) => setStorePhone(e.target.value)}
                        placeholder="22123456"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 text-right font-mono tabular-nums focus:outline-none focus:border-teal-700"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1">
                        اسم المالك
                      </label>
                      <input
                        type="text"
                        required
                        minLength={VALIDATION_LIMITS.ownerNameMin}
                        maxLength={VALIDATION_LIMITS.ownerNameMax}
                        value={storeOwnerName}
                        onChange={(e) => setStoreOwnerName(e.target.value)}
                        placeholder="الاسم الكامل لمالك المحل"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-teal-700"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1">
                        حالة الاعتماد
                      </label>
                      <select
                        value={storeStatus}
                        onChange={(e) =>
                          setStoreStatus(e.target.value as StoreStatus)
                        }
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-teal-700"
                      >
                        <option value="active">معتمد ومفعل</option>
                        <option value="pending">قيد المراجعة</option>
                        <option value="inactive">معلق مؤقتاً</option>
                      </select>
                    </div>

                    <div className="sm:col-span-2 space-y-2">
                      <NouakchottPlaceInput
                        id="admin-store-location-search"
                        label="البحث عن الموقع في نواكشوط"
                        valueLabel={storeLocationAddress}
                        placeholder="ابحث عن الحي أو المعلم التجاري..."
                        suggestedPlaces={nouakchottPlaces}
                        onSelectLocation={(loc) => {
                          setStoreLocationAddress(loc.name);
                          setStoreLat(loc.lat);
                          setStoreLng(loc.lng);
                        }}
                      />

                      <div>
                        <label className="block text-xs font-semibold text-slate-800 mb-1">
                          الموقع (العنوان التفصيلي)
                        </label>
                        <input
                          type="text"
                          required
                          minLength={VALIDATION_LIMITS.addressMin}
                          maxLength={VALIDATION_LIMITS.addressMax}
                          value={storeLocationAddress}
                          onChange={(e) =>
                            setStoreLocationAddress(e.target.value)
                          }
                          placeholder="مثلاً: تفرغ زينة — شارع المختار ولد داداه"
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-teal-700"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end pt-3 border-t border-slate-200">
                    <button
                      type="submit"
                      disabled={busyAction}
                      className="px-5 py-2.5 bg-teal-700 text-white text-xs font-semibold rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      {busyAction ? 'جاري الحفظ...' : 'حفظ بيانات المحل'}
                    </button>
                  </div>
                </form>
              )}

              <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
                  {[
                    { id: 'all', label: 'جميع المحلات' },
                    { id: 'pending', label: 'قيد المراجعة' },
                    { id: 'active', label: 'معتمد ومفعل' },
                    { id: 'inactive', label: 'معلق' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() =>
                        setStoreStatusFilter(tab.id as 'all' | StoreStatus)
                      }
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        storeStatusFilter === tab.id
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={openNewStoreForm}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-teal-700 text-white text-xs font-semibold rounded-lg hover:bg-teal-800 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>تسجيل محل تجاري</span>
                </button>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h2 className="text-sm font-bold text-slate-900">
                    سجل المحلات التجارية ({stores.length})
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    إدارة المحلات الشريكة: اسم المحل، رقم الهاتف، اسم المالك، والموقع في نواكشوط
                  </p>
                </div>

                {isLoadingStores ? (
                  <div className="p-6 space-y-3">
                    {[1, 2].map((i) => (
                      <div
                        key={i}
                        className="h-20 bg-slate-100 rounded animate-pulse"
                      />
                    ))}
                  </div>
                ) : (
                  (() => {
                    const filteredStores = stores.filter((st) =>
                      storeStatusFilter === 'all'
                        ? true
                        : st.status === storeStatusFilter
                    );

                    if (filteredStores.length === 0) {
                      return (
                        <div className="p-10 text-center text-sm text-slate-600">
                          لا توجد محلات تجارية مسجلة مطابقة للتصفية الحالية.
                        </div>
                      );
                    }

                    return (
                      <div className="divide-y divide-slate-200">
                        {filteredStores.map((st) => {
                          const meta = STORE_STATUS_META[st.status];
                          return (
                            <div
                              key={st.id}
                              className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                            >
                              <div className="space-y-1 min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h3 className="text-sm font-bold text-slate-900">
                                    {st.storeName}
                                  </h3>
                                  <span
                                    className={`px-2 py-0.5 text-xs font-semibold rounded border whitespace-nowrap ${meta.badgeClass}`}
                                  >
                                    {meta.label}
                                  </span>
                                </div>

                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-700">
                                  <span>
                                    المالك:{' '}
                                    <strong className="text-slate-900">
                                      {st.ownerName}
                                    </strong>
                                  </span>
                                  <span className="text-slate-300" aria-hidden="true">
                                    ·
                                  </span>
                                  <span>
                                    الهاتف:{' '}
                                    <strong
                                      className="font-mono text-slate-900 tabular-nums"
                                      dir="ltr"
                                    >
                                      {st.phone}
                                    </strong>
                                  </span>
                                  <span className="text-slate-300" aria-hidden="true">
                                    ·
                                  </span>
                                  <span className="inline-flex items-center gap-1">
                                    <MapPin className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                                    <span>{st.locationAddress}</span>
                                  </span>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                {st.status !== 'active' && (
                                  <button
                                    type="button"
                                    disabled={busyAction}
                                    onClick={() =>
                                      void handleChangeStoreStatus(st, 'active')
                                    }
                                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                                  >
                                    اعتماد وتفعيل
                                  </button>
                                )}
                                {st.status === 'active' && (
                                  <button
                                    type="button"
                                    disabled={busyAction}
                                    onClick={() =>
                                      void handleChangeStoreStatus(st, 'inactive')
                                    }
                                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100 cursor-pointer"
                                  >
                                    تعليق مؤقت
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => openEditStoreForm(st)}
                                  className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                                >
                                  تعديل
                                </button>

                                {isAdmin &&
                                  (confirmDeleteStoreId === st.id ? (
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        disabled={busyAction}
                                        onClick={() =>
                                          void handleDeleteStore(st.id)
                                        }
                                        className="px-2.5 py-1.5 bg-red-600 text-white text-xs font-semibold rounded-lg hover:bg-red-700 cursor-pointer"
                                      >
                                        تأكيد
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setConfirmDeleteStoreId(null)
                                        }
                                        className="px-2 py-1.5 text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                                      >
                                        إلغاء
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setConfirmDeleteStoreId(st.id)
                                      }
                                      aria-label={`حذف ${st.storeName}`}
                                      className="p-1.5 text-red-700 border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()
                )}
              </div>
            </div>
          )}

          {/* REVIEWS MODERATION TAB */}
          {activeTab === 'reviews' && (
            <div className="space-y-6">
              {/* Review Dimension Summary Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-slate-200 bg-white">
                <div className="p-5">
                  <p className="text-xs text-slate-500 mb-1">
                    متوسط تجربة التوصيل
                  </p>
                  <p className="text-2xl font-bold text-slate-900 tabular-nums">
                    {metrics.avgDelivery.toFixed(1)} / ٥
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-xs text-slate-500 mb-1">
                    متوسط أداء المندوبين
                  </p>
                  <p className="text-2xl font-bold text-slate-900 tabular-nums">
                    {metrics.avgCourier.toFixed(1)} / ٥
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-xs text-slate-500 mb-1">
                    متوسط الالتزام بالوقت
                  </p>
                  <p className="text-2xl font-bold text-slate-900 tabular-nums">
                    {metrics.avgPunctuality.toFixed(1)} / ٥
                  </p>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  {[
                    { id: 'all', label: 'جميع المراجعات' },
                    { id: 'public', label: 'منشورة' },
                    { id: 'hidden', label: 'مخفية' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() =>
                        setReviewVisibilityFilter(
                          tab.id as 'all' | 'public' | 'hidden'
                        )
                      }
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        reviewVisibilityFilter === tab.id
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <select
                  aria-label="تصفية التقييمات حسب المندوب"
                  value={reviewCourierFilter}
                  onChange={(e) => setReviewCourierFilter(e.target.value)}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-teal-700"
                >
                  <option value="all">جميع المندوبين</option>
                  {couriers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                {isLoadingReviews ? (
                  <div className="p-6 space-y-3">
                    {[1, 2, 3].map((i) => (
                      <div
                        key={i}
                        className="h-20 bg-slate-100 rounded animate-pulse"
                      />
                    ))}
                  </div>
                ) : filteredReviews.length === 0 ? (
                  <div className="p-10 text-center text-sm text-slate-600">
                    لا توجد تقييمات مطابقة للتصفية الحالية.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {filteredReviews.map((rev) => {
                      const dateLabel = new Intl.DateTimeFormat('ar-MR', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      }).format(new Date(rev.createdAtMs));

                      return (
                        <div
                          key={rev.id}
                          className="p-5 flex flex-wrap items-start justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                        >
                          <div className="space-y-1.5 flex-1 min-w-[260px]">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                              <strong className="text-sm text-slate-900">
                                {rev.authorName}
                              </strong>
                              <span aria-hidden="true">·</span>
                              <span>المندوب: {rev.courierName}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {rev.trackingCode}
                              </span>
                              <span aria-hidden="true">·</span>
                              <time>{dateLabel}</time>
                              <span aria-hidden="true">·</span>
                              <span
                                className={`font-semibold ${
                                  rev.isPublic
                                    ? 'text-emerald-700'
                                    : 'text-amber-700'
                                }`}
                              >
                                {rev.isPublic ? 'منشور للعملاء' : 'مخفي'}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 tabular-nums">
                              <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                                <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                                {rev.overallRating.toFixed(1)}
                              </span>
                              <span>تجربة التوصيل {rev.deliveryRating}/٥</span>
                              <span aria-hidden="true">·</span>
                              <span>أداء المندوب {rev.courierRating}/٥</span>
                              <span aria-hidden="true">·</span>
                              <span>الالتزام {rev.punctualityRating}/٥</span>
                            </div>

                            <p className="text-sm text-slate-800 leading-relaxed pt-1">
                              {rev.comment}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() =>
                                void handleToggleReviewVisibility(rev)
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                            >
                              {rev.isPublic ? (
                                <>
                                  <EyeOff className="w-3.5 h-3.5" />
                                  <span>إخفاء</span>
                                </>
                              ) : (
                                <>
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>نشر</span>
                                </>
                              )}
                            </button>

                            {isAdmin &&
                              (confirmDeleteReviewId === rev.id ? (
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={busyAction}
                                    onClick={() =>
                                      void handleDeleteReview(rev.id)
                                    }
                                    className="px-2.5 py-1.5 bg-red-600 text-white text-xs font-semibold rounded-lg hover:bg-red-700 cursor-pointer"
                                  >
                                    تأكيد الحذف
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteReviewId(null)}
                                    className="px-2 py-1.5 text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                                  >
                                    إلغاء
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteReviewId(rev.id)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>حذف</span>
                                </button>
                              ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* VOICE ORDERS TAB (ADMIN & MANAGE ORDERS STAFF) */}
          {canManageOrders &&
            activeTab === 'voice' &&
            onQuoteVoiceOrderAdmin &&
            onConvertVoiceOrderAdmin &&
            onDeleteVoiceOrderAdmin && (
              <AdminVoiceOrdersTab
                voiceOrders={voiceOrders}
                isLoading={isLoadingVoiceOrders}
                isAdmin={isAdmin}
                onSendQuote={onQuoteVoiceOrderAdmin}
                onConvertToOrder={onConvertVoiceOrderAdmin}
                onDeleteVoiceOrder={onDeleteVoiceOrderAdmin}
                onNotify={notify}
              />
            )}

          {/* PRICING & PROMO OFFERS TAB (SUPER ADMIN ONLY) */}
          {isAdmin && activeTab === 'pricing' && (
            <PricingOffersTab
              pricingConfig={pricingConfig}
              promoCodes={promoCodes}
              isLoadingPromos={isLoadingPromos}
              onSavePricing={onSavePricingConfigAdmin}
              onSavePromoCode={onSavePromoCodeAdmin}
              onTogglePromoActive={onTogglePromoActiveAdmin}
              onDeletePromoCode={onDeletePromoCodeAdmin}
              onNotify={notify}
            />
          )}

          {/* TEAM / STAFF MANAGEMENT TAB (SUPER ADMIN ONLY) */}
          {isAdmin && activeTab === 'staff' && (
            <StaffManagementTab
              staffMembers={staffMembers}
              isLoadingStaff={isLoadingStaff}
              currentAdminEmail={user.email || ''}
              onSaveStaff={onSaveStaffMemberAdmin}
              onToggleStaffActive={onToggleStaffActiveAdmin}
              onDeleteStaff={onDeleteStaffMemberAdmin}
              onNotify={notify}
            />
          )}
        </div>
      </div>

      {isAdmin && (
        <RegisteredPeopleExportModal
          open={showExportModal}
          onClose={() => setShowExportModal(false)}
          couriers={couriers}
          courierPrivateMap={courierPrivateMap}
          walletsMap={walletsMap}
          orders={orders}
          stores={stores}
          onLoadRegisteredUsers={onLoadRegisteredUsersAdmin}
        />
      )}
    </div>
  );
}
