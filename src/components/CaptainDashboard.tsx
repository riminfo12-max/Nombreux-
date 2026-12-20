import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  ArrowRight,
  Ban,
  Banknote,
  Bell,
  BellOff,
  BellRing,
  Building2,
  Car,
  CheckCircle2,
  ChevronLeft,
  Clock,
  CreditCard,
  ExternalLink,
  KeyRound,
  LocateFixed,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  MessageCircle,
  Navigation,
  PackageCheck,
  Phone,
  Power,
  ShieldAlert,
  Star,
  UserPlus,
  UserRound,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  CURRENCY_LABEL,
  NOUAKCHOTT_CENTER,
  ORDER_STATUS_META,
  SERVICE_OPTIONS,
  VEHICLE_OPTIONS,
} from '../data/catalog';
import { useNouakchottPlaces } from '../hooks/useNouakchottPlaces';
import type {
  CaptainAccount,
  CaptainWallet,
  Courier,
  CourierPrivateDetails,
  DeliveryOrder,
  DeliveryReview,
  OrderStatus,
  VehicleType,
  WalletTransaction,
} from '../types';
import { ResilientImage } from './ResilientImage';
import {
  checkAndTriggerMapsQuotaError,
  getMapsQuotaExceeded,
  useMapsQuotaExceeded,
} from '../utils/mapsQuota';
import { getEffectiveCaptainCode } from '../utils/captainCode';

type CaptainDrawerSection =
  | 'menu'
  | 'incoming'
  | 'active'
  | 'completed'
  | 'wallet'
  | 'profile';
type AuthGateTab = 'login' | 'register';
type CaptainMapPin =
  | { kind: 'captain' }
  | { kind: 'pickup'; order: DeliveryOrder }
  | { kind: 'dropoff'; order: DeliveryOrder }
  | null;

const OFFER_COUNTDOWN_SECONDS = 30;
const OFFER_RING_INTERVAL_MS = 2800;

interface OfferCountdownMeta {
  remainingSec: number;
  progressRatio: number;
  isUrgent: boolean;
  isCritical: boolean;
}

function computeOfferCountdown(
  deadlineMs: number | undefined,
  nowMs: number
): OfferCountdownMeta {
  const remainingMs =
    deadlineMs === undefined
      ? OFFER_COUNTDOWN_SECONDS * 1000
      : Math.max(0, deadlineMs - nowMs);
  const remainingSec = Math.ceil(remainingMs / 1000);
  const progressRatio = Math.min(
    1,
    Math.max(0, remainingMs / (OFFER_COUNTDOWN_SECONDS * 1000))
  );
  return {
    remainingSec,
    progressRatio,
    isUrgent: remainingSec <= 10,
    isCritical: remainingSec <= 5,
  };
}

function OfferCountdownBar({
  remainingSec,
  progressRatio,
  isUrgent,
  isCritical,
  soundEnabled,
  compact = false,
}: OfferCountdownMeta & {
  soundEnabled: boolean;
  compact?: boolean;
}) {
  const fillWidth = Math.max(0, Math.min(100, progressRatio * 100));
  const surfaceClass = isCritical
    ? 'bg-rose-50/95 border-rose-300 text-rose-950'
    : isUrgent
      ? 'bg-amber-50/95 border-amber-300 text-amber-950'
      : 'bg-teal-50/90 border-teal-200/90 text-teal-950';
  const timerClass = isCritical
    ? 'bg-rose-600 text-white animate-pulse'
    : isUrgent
      ? 'bg-amber-600 text-white'
      : 'bg-teal-700 text-white';
  const barFillClass = isCritical
    ? 'fill-rose-600'
    : isUrgent
      ? 'fill-amber-500'
      : 'fill-teal-600';
  const barTrackClass = isCritical
    ? 'fill-rose-200/80'
    : isUrgent
      ? 'fill-amber-200/80'
      : 'fill-teal-200/80';

  return (
    <div
      className={`border rounded-2xl space-y-2 transition-colors ${surfaceClass} ${
        compact ? 'px-3 py-2' : 'px-3.5 py-2.5'
      }`}
    >
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          {soundEnabled ? (
            <BellRing
              className={`shrink-0 ${
                compact ? 'w-3.5 h-3.5' : 'w-4 h-4'
              } ${isCritical ? 'text-rose-700 animate-bounce' : 'text-current'}`}
            />
          ) : (
            <BellOff
              className={`shrink-0 ${
                compact ? 'w-3.5 h-3.5' : 'w-4 h-4'
              } opacity-60`}
            />
          )}
          <span
            className={`${
              compact ? 'text-[11px]' : 'text-xs'
            } font-semibold truncate`}
          >
            {compact
              ? 'ينتقل تلقائياً لكابتن آخر عند 0'
              : 'مهلة قبول المشوار — يتحوّل تلقائياً عند انتهاء الوقت'}
          </span>
        </div>
        <span
          className={`shrink-0 inline-flex items-center justify-center rounded-lg font-mono font-bold tabular-nums leading-none ${
            compact ? 'px-2 py-1 text-[11px] min-w-[44px]' : 'px-2.5 py-1.5 text-xs min-w-[54px]'
          } ${timerClass}`}
          aria-live="polite"
        >
          {remainingSec} ث
        </span>
      </div>
      <svg
        viewBox="0 0 100 4"
        className="w-full h-1.5 rounded-full overflow-hidden block"
        preserveAspectRatio="none"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={OFFER_COUNTDOWN_SECONDS}
        aria-valuenow={remainingSec}
        aria-label="العد التنازلي لقبول المشوار"
      >
        <rect x="0" y="0" width="100" height="4" rx="2" className={barTrackClass} />
        <rect
          x={100 - fillWidth}
          y="0"
          width={fillWidth}
          height="4"
          rx="2"
          className={`${barFillClass} transition-all duration-200 ease-linear`}
        />
      </svg>
    </div>
  );
}

interface CaptainMapViewportSyncProps {
  lat: number;
  lng: number;
  recenterNonce: number;
  focusedOrder: DeliveryOrder | null;
}

function CaptainMapViewportSync({
  lat,
  lng,
  recenterNonce,
  focusedOrder,
}: CaptainMapViewportSyncProps) {
  const map = useMap();

  useEffect(() => {
    if (!map) return;
    map.panTo({ lat, lng });
    if (recenterNonce > 0) {
      const currentZoom = map.getZoom() ?? 13;
      if (currentZoom < 14) {
        map.setZoom(14);
      }
    }
  }, [map, lat, lng, recenterNonce]);

  useEffect(() => {
    if (!map || !focusedOrder) return;
    if (focusedOrder.status === 'delivered' || focusedOrder.status === 'cancelled') {
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    bounds.extend({ lat, lng });
    bounds.extend({ lat: focusedOrder.pickupLat, lng: focusedOrder.pickupLng });
    bounds.extend({ lat: focusedOrder.dropoffLat, lng: focusedOrder.dropoffLng });
    map.fitBounds(bounds, { top: 96, right: 48, bottom: 230, left: 48 });
  }, [map, focusedOrder?.id]);

  return null;
}

function CaptainRouteOverlay({
  focusedOrder,
  vehicleType,
}: {
  focusedOrder: DeliveryOrder | null;
  vehicleType: VehicleType;
}) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylineRef = useRef<google.maps.Polyline | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: ReturnType<typeof google.maps.routes.Route.computeRoutes>;
  } | null>(null);

  const originLat = focusedOrder?.pickupLat ?? 0;
  const originLng = focusedOrder?.pickupLng ?? 0;
  const destLat = focusedOrder?.dropoffLat ?? 0;
  const destLng = focusedOrder?.dropoffLng ?? 0;
  const orderId = focusedOrder?.id ?? '';
  const orderStatus = focusedOrder?.status ?? 'delivered';
  const isActiveTrip =
    Boolean(focusedOrder) &&
    orderStatus !== 'delivered' &&
    orderStatus !== 'cancelled';

  const travelMode: google.maps.TravelModeString =
    vehicleType === 'motorcycle' ? 'TWO_WHEELER' : 'DRIVING';
  const requestKey = `${orderId}:${originLat.toFixed(5)},${originLng.toFixed(5)}->${destLat.toFixed(5)},${destLng.toFixed(5)}:${travelMode}`;

  useEffect(() => {
    if (!isActiveTrip || !map || !routesLib || getMapsQuotaExceeded()) {
      if (polylineRef.current) {
        polylineRef.current.setMap(null);
        polylineRef.current = null;
      }
      return;
    }

    if (lastFetchedKeyRef.current === requestKey && polylineRef.current) {
      if (polylineRef.current.getMap() !== map) {
        polylineRef.current.setMap(map);
      }
      return;
    }

    let cancelled = false;
    let activePromise: ReturnType<typeof google.maps.routes.Route.computeRoutes>;

    if (inFlightRef.current?.key === requestKey) {
      activePromise = inFlightRef.current.promise;
    } else {
      if (polylineRef.current) {
        polylineRef.current.setMap(null);
        polylineRef.current = null;
      }
      activePromise = routesLib.Route.computeRoutes({
        origin: { lat: originLat, lng: originLng },
        destination: { lat: destLat, lng: destLng },
        travelMode,
        fields: ['path'],
      });
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        const rawPath = routes?.[0]?.path ?? [];
        const path = rawPath.map((pt) => {
          const maybeFn = pt as unknown as {
            lat: number | (() => number);
            lng: number | (() => number);
          };
          return {
            lat:
              typeof maybeFn.lat === 'function'
                ? maybeFn.lat()
                : Number(maybeFn.lat),
            lng:
              typeof maybeFn.lng === 'function'
                ? maybeFn.lng()
                : Number(maybeFn.lng),
          };
        });
        if (path.length < 2) return;
        polylineRef.current = new google.maps.Polyline({
          path,
          geodesic: true,
          strokeColor: '#0f766e',
          strokeOpacity: 0.9,
          strokeWeight: 5,
          map,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        checkAndTriggerMapsQuotaError(err);
      });

    return () => {
      cancelled = true;
      if (polylineRef.current) {
        polylineRef.current.setMap(null);
      }
    };
  }, [
    map,
    routesLib,
    isActiveTrip,
    requestKey,
    originLat,
    originLng,
    destLat,
    destLng,
    travelMode,
  ]);

  return null;
}

export interface CaptainSessionState {
  token: string;
  phone: string;
  courierId: string;
  companyName: string;
  expiresAt: number;
}

export interface PersonalCaptainRegisterInput {
  name: string;
  phone: string;
  nationalId: string;
  vehicleType: VehicleType;
  vehicleLabel: string;
  vehicleModel: string;
  plateNumber: string;
  cityArea: string;
  specialty: string;
}

interface OtpDispatchState {
  normalizedPhone: string;
  maskedPhone: string;
  companyName: string;
  expiresInSeconds: number;
  mode: 'whatsapp_live' | 'whatsapp_preview';
  previewCode?: string;
  previewMessage?: string;
}

interface CaptainDashboardProps {
  user: User | null;
  isAdmin: boolean;
  captainAccount: CaptainAccount | null;
  isLoadingCaptainAccount: boolean;
  activeCourier: (Courier & { liveRating: number; liveReviewCount: number }) | null;
  activeCourierPrivate?: CourierPrivateDetails;
  courierPrivateMap: Record<string, CourierPrivateDetails>;
  wallet: CaptainWallet | null;
  walletTransactions: WalletTransaction[];
  commissionRatePercent: number;
  orders: DeliveryOrder[];
  reviews: DeliveryReview[];
  isLoadingOrders: boolean;
  captainSession: CaptainSessionState | null;
  onSetCaptainSession: (session: CaptainSessionState | null) => void;
  onCaptainLogout: () => Promise<void>;
  onSignIn: () => Promise<void>;
  onExitCaptain: () => void;
  onAdvanceOrder: (order: DeliveryOrder) => Promise<void>;
  onAcceptIncomingOrder: (order: DeliveryOrder, courier: Courier) => Promise<void>;
  onRejectIncomingOrder: (order: DeliveryOrder, courier: Courier) => Promise<void>;
  onUpdateStatusOrLocation: (
    courier: Courier,
    updates: { isAvailable: boolean; currentLat: number; currentLng: number }
  ) => Promise<void>;
  onRegisterPersonalCaptain: (
    input: PersonalCaptainRegisterInput
  ) => Promise<string>;
  onLinkExistingCaptainAccount: (
    courierId: string,
    phone: string
  ) => Promise<void>;
}

const CAPTAIN_STAGE_STEPS: Array<{
  status: OrderStatus;
  label: string;
  progress: number;
}> = [
  { status: 'pending', label: 'طلب جديد', progress: 0 },
  { status: 'picked_up', label: 'تم الاستلام', progress: 30 },
  { status: 'in_transit', label: 'في الطريق', progress: 65 },
  { status: 'delivered', label: 'تم التسليم', progress: 100 },
];

const NOUAKCHOTT_DISTRICTS = [
  'تفرغ زينة - لكصر',
  'تفرغ زينة',
  'لكصر',
  'عرفات',
  'السبخة - الميناء',
  'دار النعيم - توجونين',
  'تيارت',
  'كافة مقاطعات نواكشوط',
];

function normalizePhoneClient(raw: string): string {
  const cleaned = raw.trim().replace(/[\s\-().]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('00')) return `+${cleaned.slice(2)}`;
  if (!cleaned.startsWith('+')) {
    if (/^[0-9]{8}$/.test(cleaned)) return `+222${cleaned}`;
    if (/^222[0-9]{8}$/.test(cleaned)) return `+${cleaned}`;
    if (/^[1-9][0-9]{7,14}$/.test(cleaned)) return `+${cleaned}`;
  }
  return cleaned;
}

export function CaptainDashboard({
  user,
  isAdmin,
  captainAccount,
  isLoadingCaptainAccount,
  activeCourier,
  activeCourierPrivate,
  courierPrivateMap,
  wallet,
  walletTransactions,
  commissionRatePercent,
  orders,
  reviews,
  isLoadingOrders,
  captainSession,
  onSetCaptainSession,
  onCaptainLogout,
  onSignIn,
  onExitCaptain,
  onAdvanceOrder,
  onAcceptIncomingOrder,
  onRejectIncomingOrder,
  onUpdateStatusOrLocation,
  onRegisterPersonalCaptain,
  onLinkExistingCaptainAccount,
}: CaptainDashboardProps) {
  const walletBalance = wallet?.balance ?? 0;
  const walletRecharged = wallet?.totalRecharged ?? 0;
  const walletCommissionDeducted = wallet?.totalCommissionDeducted ?? 0;
  const { places: nouakchottPlaces } = useNouakchottPlaces();

  // Auth Gate & OTP State
  const [authTab, setAuthTab] = useState<AuthGateTab>('login');
  const [loginPhone, setLoginPhone] = useState('');
  const [loginOtpCode, setLoginOtpCode] = useState('');
  const [otpDispatch, setOtpDispatch] = useState<OtpDispatchState | null>(null);
  const [verifiedPendingSession, setVerifiedPendingSession] =
    useState<CaptainSessionState | null>(null);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);

  // Registration Form State
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regNationalId, setRegNationalId] = useState('');
  const [regVehicleType, setRegVehicleType] =
    useState<VehicleType>('motorcycle');
  const [regVehicleModel, setRegVehicleModel] = useState('');
  const [regPlateNumber, setRegPlateNumber] = useState('');
  const [regCityArea, setRegCityArea] = useState(NOUAKCHOTT_DISTRICTS[0]);
  const [regOtpCode, setRegOtpCode] = useState('');
  const [regOtpDispatch, setRegOtpDispatch] = useState<OtpDispatchState | null>(
    null
  );
  const [regVerifiedSession, setRegVerifiedSession] =
    useState<CaptainSessionState | null>(null);
  const [isRegistering, setIsRegistering] = useState(false);

  // Active Captain Workspace State
  const apiStatus = useApiLoadingStatus();
  const quotaExceeded = useMapsQuotaExceeded();
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [drawerSection, setDrawerSection] =
    useState<CaptainDrawerSection>('menu');
  const [isTripCardMinimized, setIsTripCardMinimized] = useState(false);
  const [recenterNonce, setRecenterNonce] = useState(0);
  const [selectedMapPin, setSelectedMapPin] = useState<CaptainMapPin>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [busyDuty, setBusyDuty] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [autoGpsEnabled, setAutoGpsEnabled] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [newIncomingOrderAlert, setNewIncomingOrderAlert] =
    useState<DeliveryOrder | null>(null);
  const [countdownNowMs, setCountdownNowMs] = useState<number>(() => Date.now());
  const seenIncomingIdsRef = useRef<Set<string> | null>(null);
  const offerDeadlinesRef = useRef<Map<string, number>>(new Map());
  const autoTransferredIdsRef = useRef<Set<string>>(new Set());
  const busyOrderIdRef = useRef<string | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const lastGpsSyncRef = useRef<{
    lat: number;
    lng: number;
    timestamp: number;
  } | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Prefill registered phone when returning captain already has a bound account
  useEffect(() => {
    if (captainAccount?.phone && !loginPhone) {
      setLoginPhone(captainAccount.phone);
    }
  }, [captainAccount?.phone, loginPhone]);

  useEffect(() => {
    if (user?.displayName && !regName) {
      setRegName(user.displayName);
    }
  }, [user?.displayName, regName]);

  // Cooldown timer for OTP resend
  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSec]);

  // Automatically finalize session once Google Auth finishes if OTP was already verified
  useEffect(() => {
    if (!user || !verifiedPendingSession || captainSession) return;
    if (captainAccount && activeCourier) {
      const accountPhone = normalizePhoneClient(captainAccount.phone);
      const sessionPhone = normalizePhoneClient(verifiedPendingSession.phone);
      if (accountPhone === sessionPhone || isAdmin) {
        onSetCaptainSession({
          ...verifiedPendingSession,
          courierId: captainAccount.courierId,
        });
        setVerifiedPendingSession(null);
      }
    }
  }, [
    user,
    verifiedPendingSession,
    captainSession,
    captainAccount,
    activeCourier,
    isAdmin,
    onSetCaptainSession,
  ]);

  const requestWhatsAppOtp = async (
    rawPhone: string,
    target: 'login' | 'register'
  ) => {
    setOtpError(null);
    if (!rawPhone.trim()) {
      setOtpError('يرجى إدخال رقم الواتساب أولاً.');
      return;
    }

    setOtpBusy(true);
    try {
      const response = await fetch('/api/captain/otp/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: rawPhone.trim() }),
      });
      const data = await response.json();
      if (!response.ok || !data.ok) {
        setOtpError(data.error || 'تعذر إرسال رمز التحقق عبر واتساب.');
        return;
      }

      const dispatch: OtpDispatchState = {
        normalizedPhone: String(data.normalizedPhone),
        maskedPhone: String(data.maskedPhone),
        companyName: String(data.companyName || 'cargo'),
        expiresInSeconds: Number(data.expiresInSeconds || 300),
        mode:
          data.mode === 'whatsapp_live'
            ? 'whatsapp_live'
            : 'whatsapp_preview',
        previewCode:
          typeof data.previewCode === 'string' ? data.previewCode : undefined,
        previewMessage:
          typeof data.previewMessage === 'string'
            ? data.previewMessage
            : undefined,
      };

      if (target === 'login') {
        setOtpDispatch(dispatch);
        setLoginPhone(dispatch.normalizedPhone);
        setLoginOtpCode('');
      } else {
        setRegOtpDispatch(dispatch);
        setRegPhone(dispatch.normalizedPhone);
        setRegOtpCode('');
      }
      setCooldownSec(30);
    } catch {
      setOtpError('تعذر الاتصال بخدمة إرسال واتساب. يرجى المحاولة مجدداً.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyLoginOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpError(null);
    const phoneToVerify = otpDispatch?.normalizedPhone || loginPhone.trim();
    if (!phoneToVerify || loginOtpCode.trim().length !== 6) {
      setOtpError('يرجى إدخال رمز التحقق المكون من 6 أرقام.');
      return;
    }

    setOtpBusy(true);
    try {
      const response = await fetch('/api/captain/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: phoneToVerify,
          code: loginOtpCode.trim(),
          courierId: captainAccount?.courierId || '',
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.ok) {
        setOtpError(data.error || 'تعذر التحقق من رمز واتساب.');
        return;
      }

      const nextSession: CaptainSessionState = {
        token: String(data.token),
        phone: String(data.phone),
        courierId: String(data.courierId || captainAccount?.courierId || ''),
        companyName: String(data.companyName || 'cargo'),
        expiresAt: Number(data.expiresAt || Date.now() + 3600 * 1000),
      };

      if (!user) {
        setVerifiedPendingSession(nextSession);
        return;
      }

      if (captainAccount) {
        const boundPhone = normalizePhoneClient(captainAccount.phone);
        if (boundPhone !== normalizePhoneClient(nextSession.phone) && !isAdmin) {
          setOtpError(
            `هذا الحساب الشخصي مرتبط برقم الواتساب (${captainAccount.phone}). يرجى التحقق بالرقم المسجل أو استخدام حساب آخر.`
          );
          return;
        }
        onSetCaptainSession({
          ...nextSession,
          courierId: captainAccount.courierId,
        });
        return;
      }

      // If Admin registered a fleet driver with this phone, auto-link this personal captain account
      if (isAdmin) {
        const matchedEntry = Object.values(courierPrivateMap).find(
          (entry) =>
            normalizePhoneClient(entry.phone) ===
            normalizePhoneClient(nextSession.phone)
        );
        if (matchedEntry) {
          await onLinkExistingCaptainAccount(
            matchedEntry.courierId,
            nextSession.phone
          );
          onSetCaptainSession({
            ...nextSession,
            courierId: matchedEntry.courierId,
          });
          return;
        }
      }

      // New captain: phone is now verified; guide directly to personal captain registration
      setRegPhone(nextSession.phone);
      setRegVerifiedSession(nextSession);
      setAuthTab('register');
      setOtpError(
        'تم التحقق من رقم الواتساب بنجاح! أكمل بيانات مركبتك أدناه لفتح حسابك الخاص في شركة cargo.'
      );
    } catch {
      setOtpError('حدث خطأ أثناء التحقق من الرمز. يرجى المحاولة مجدداً.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyRegistrationOtp = async () => {
    setOtpError(null);
    const phoneToVerify = regOtpDispatch?.normalizedPhone || regPhone.trim();
    if (!phoneToVerify || regOtpCode.trim().length !== 6) {
      setOtpError('أدخل رمز التحقق المكون من 6 أرقام المرسل عبر واتساب cargo.');
      return;
    }

    setOtpBusy(true);
    try {
      const response = await fetch('/api/captain/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: phoneToVerify,
          code: regOtpCode.trim(),
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.ok) {
        setOtpError(data.error || 'تعذر تأكيد رمز التحقق.');
        return;
      }

      setRegVerifiedSession({
        token: String(data.token),
        phone: String(data.phone),
        courierId: '',
        companyName: String(data.companyName || 'cargo'),
        expiresAt: Number(data.expiresAt || Date.now() + 3600 * 1000),
      });
      setRegPhone(String(data.phone));
    } catch {
      setOtpError('تعذر الاتصال بخدمة التحقق.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleCompleteRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpError(null);

    if (!user) {
      setOtpError('يرجى تسجيل الدخول بحساب جوجل أولاً لحفظ حساب الكابتن الخاص بك.');
      return;
    }
    if (!regVerifiedSession) {
      setOtpError('يرجى توثيق رقم الواتساب عبر رمز شركة cargo أولاً.');
      return;
    }
    if (
      regName.trim().length < 2 ||
      regNationalId.trim().length < 4 ||
      regVehicleModel.trim().length < 2 ||
      regPlateNumber.trim().length < 2
    ) {
      setOtpError(
        'يرجى استكمال الاسم والرقم الوطني ونوع المركبة ورقم اللوحة بشكل صحيح.'
      );
      return;
    }

    setIsRegistering(true);
    try {
      const vehicleMeta = VEHICLE_OPTIONS.find((v) => v.id === regVehicleType);
      const vehicleLabel =
        regVehicleModel.trim() || vehicleMeta?.label || 'مركبة توصيل';
      const newCourierId = await onRegisterPersonalCaptain({
        name: regName.trim(),
        phone: regVerifiedSession.phone,
        nationalId: regNationalId.trim(),
        vehicleType: regVehicleType,
        vehicleLabel,
        vehicleModel: regVehicleModel.trim(),
        plateNumber: regPlateNumber.trim(),
        cityArea: regCityArea,
        specialty:
          regVehicleType === 'motorcycle'
            ? 'توصيل سريع بالدراجة النارية — شركة cargo'
            : 'توصيل طرود وطلبات محمية بالسيارة — شركة cargo',
      });
      onSetCaptainSession({
        ...regVerifiedSession,
        courierId: newCourierId,
      });
    } catch (err) {
      setOtpError(
        err instanceof Error
          ? err.message
          : 'تعذر إنشاء حساب الكابتن الخاص بك حالياً.'
      );
    } finally {
      setIsRegistering(false);
    }
  };

  // Orders partitioned strictly for THIS signed-in Captain's personal courierId
  const {
    incomingOrders,
    activeTrips,
    completedTrips,
    codCollectedTotal,
    totalEarnings,
  } = useMemo(() => {
    if (!activeCourier) {
      return {
        incomingOrders: [] as DeliveryOrder[],
        activeTrips: [] as DeliveryOrder[],
        completedTrips: [] as DeliveryOrder[],
        codCollectedTotal: 0,
        totalEarnings: 0,
      };
    }

    const myTrips = orders.filter((o) => o.courierId === activeCourier.id);
    const incoming = orders.filter(
      (o) =>
        o.status === 'pending' &&
        !(o.rejectedCourierIds ?? []).includes(activeCourier.id)
    );
    const active = myTrips.filter(
      (o) => o.status === 'picked_up' || o.status === 'in_transit'
    );
    const completed = myTrips.filter((o) => o.status === 'delivered');
    const total = completed.reduce((acc, o) => acc + o.priceSar, 0);
    const cod = completed
      .filter((o) => o.paymentMethod === 'cod')
      .reduce((acc, o) => acc + o.priceSar, 0);

    return {
      incomingOrders: incoming,
      activeTrips: active,
      completedTrips: completed,
      codCollectedTotal: cod,
      totalEarnings: total,
    };
  }, [orders, activeCourier]);

  const isCourierSuspended = Boolean(activeCourier?.isSuspended);

  const courierReviews = useMemo(
    () =>
      activeCourier
        ? reviews.filter((r) => r.courierId === activeCourier.id)
        : [],
    [reviews, activeCourier]
  );

  const focusedOrder = useMemo(() => {
    if (selectedOrderId) {
      const explicit = orders.find(
        (o) =>
          o.id === selectedOrderId &&
          (o.courierId === activeCourier?.id ||
            (o.status === 'pending' &&
              !(o.rejectedCourierIds ?? []).includes(activeCourier?.id ?? '')))
      );
      if (explicit) return explicit;
    }
    return activeTrips[0] ?? incomingOrders[0] ?? completedTrips[0] ?? null;
  }, [
    selectedOrderId,
    orders,
    activeCourier?.id,
    activeTrips,
    incomingOrders,
    completedTrips,
  ]);

  // Keep busyOrderIdRef synced so timeout auto-transfer never races an active accept/reject
  useEffect(() => {
    busyOrderIdRef.current = busyOrderId;
  }, [busyOrderId]);

  const getOrCreateAudioCtx = useCallback((): AudioContext | null => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioCtx();
      }
      if (audioCtxRef.current.state === 'suspended') {
        void audioCtxRef.current.resume().catch(() => {});
      }
      return audioCtxRef.current;
    } catch {
      return null;
    }
  }, []);

  // Cleanup shared AudioContext on unmount
  useEffect(() => {
    return () => {
      const ctx = audioCtxRef.current;
      audioCtxRef.current = null;
      if (ctx && ctx.state !== 'closed') {
        void ctx.close().catch(() => {});
      }
    };
  }, []);

  // Unlock AudioContext on first user interaction so incoming rings play reliably
  useEffect(() => {
    const unlock = () => {
      if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
        void audioCtxRef.current.resume().catch(() => {});
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Clear, repeating dispatch double-ring sound
  const playIncomingAlertChime = useCallback(() => {
    try {
      const ctx = getOrCreateAudioCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const playRingPulse = (
        freqA: number,
        freqB: number,
        startOffset: number,
        duration: number
      ) => {
        const oscA = ctx.createOscillator();
        const oscB = ctx.createOscillator();
        const gain = ctx.createGain();
        oscA.type = 'triangle';
        oscB.type = 'sine';
        oscA.frequency.setValueAtTime(freqA, now + startOffset);
        oscB.frequency.setValueAtTime(freqB, now + startOffset);
        gain.gain.setValueAtTime(0.001, now + startOffset);
        gain.gain.exponentialRampToValueAtTime(0.14, now + startOffset + 0.02);
        gain.gain.setValueAtTime(0.12, now + startOffset + duration - 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
        oscA.connect(gain);
        oscB.connect(gain);
        gain.connect(ctx.destination);
        oscA.start(now + startOffset);
        oscB.start(now + startOffset);
        oscA.stop(now + startOffset + duration);
        oscB.stop(now + startOffset + duration);
      };
      // Classic double-ring phone/dispatch chime
      playRingPulse(880, 1174.66, 0, 0.22);
      playRingPulse(987.77, 1318.51, 0.24, 0.24);
      playRingPulse(880, 1174.66, 0.62, 0.22);
      playRingPulse(987.77, 1318.51, 0.86, 0.28);
    } catch {
      // Ignore Web Audio restrictions when user hasn't interacted yet
    }
  }, [getOrCreateAudioCtx]);

  const isCaptainReceivingOffers = Boolean(
    user &&
      captainAccount &&
      activeCourier &&
      captainSession &&
      !activeCourier.isSuspended
  );

  const handleToggleSound = useCallback(() => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    if (next && (!isCaptainReceivingOffers || incomingOrders.length === 0)) {
      playIncomingAlertChime();
    }
  }, [soundEnabled, isCaptainReceivingOffers, incomingOrders.length, playIncomingAlertChime]);

  // Sync per-order 30s deadlines & detect newly arrived incoming orders
  useEffect(() => {
    if (!isCaptainReceivingOffers) {
      seenIncomingIdsRef.current = null;
      offerDeadlinesRef.current.clear();
      if (activeCourier?.isSuspended) {
        setNewIncomingOrderAlert(null);
      }
      return;
    }

    const now = Date.now();
    const currentIds = new Set(incomingOrders.map((o) => o.id));

    // Remove deadlines for orders no longer incoming
    for (const id of Array.from(offerDeadlinesRef.current.keys())) {
      if (!currentIds.has(id)) {
        offerDeadlinesRef.current.delete(id);
      }
    }

    // Assign a fresh 30-second deadline to any newly visible incoming order
    for (const order of incomingOrders) {
      if (!offerDeadlinesRef.current.has(order.id)) {
        offerDeadlinesRef.current.set(
          order.id,
          now + OFFER_COUNTDOWN_SECONDS * 1000
        );
      }
    }

    setNewIncomingOrderAlert((prev) => {
      if (prev && !currentIds.has(prev.id)) {
        return null;
      }
      return prev;
    });

    if (seenIncomingIdsRef.current === null) {
      seenIncomingIdsRef.current = currentIds;
      setCountdownNowMs(now);
      if (incomingOrders.length > 0) {
        setNewIncomingOrderAlert((prev) => prev ?? incomingOrders[0]);
      }
      return;
    }

    const newestOrder = incomingOrders.find(
      (o) => !seenIncomingIdsRef.current?.has(o.id)
    );
    seenIncomingIdsRef.current = currentIds;
    setCountdownNowMs(now);

    if (newestOrder) {
      setNewIncomingOrderAlert(newestOrder);
      setSelectedOrderId(newestOrder.id);
      setIsTripCardMinimized(false);
    }
  }, [
    isCaptainReceivingOffers,
    activeCourier?.isSuspended,
    incomingOrders,
  ]);

  // Smooth countdown clock while incoming offers are active
  useEffect(() => {
    if (!isCaptainReceivingOffers || incomingOrders.length === 0) return;
    setCountdownNowMs(Date.now());
    const tick = window.setInterval(() => {
      setCountdownNowMs(Date.now());
    }, 250);
    return () => window.clearInterval(tick);
  }, [isCaptainReceivingOffers, incomingOrders.length]);

  // Repeating ringing sound while any unaccepted incoming offer is active
  const hasActivePendingRingOrder = useMemo(
    () =>
      isCaptainReceivingOffers &&
      incomingOrders.some((o) => !autoTransferredIdsRef.current.has(o.id)),
    [isCaptainReceivingOffers, incomingOrders]
  );

  useEffect(() => {
    if (!soundEnabled || !hasActivePendingRingOrder) return;
    playIncomingAlertChime();
    const ringTimer = window.setInterval(() => {
      playIncomingAlertChime();
    }, OFFER_RING_INTERVAL_MS);
    return () => window.clearInterval(ringTimer);
  }, [soundEnabled, hasActivePendingRingOrder, incomingOrders.length, playIncomingAlertChime]);

  // Auto-transfer incoming trip to another captain once its 30s countdown reaches 0
  useEffect(() => {
    if (!isCaptainReceivingOffers || !activeCourier || incomingOrders.length === 0) {
      return;
    }
    for (const order of incomingOrders) {
      if (order.status !== 'pending') continue;
      if (autoTransferredIdsRef.current.has(order.id)) continue;
      if (busyOrderIdRef.current === order.id) continue;
      const deadline = offerDeadlinesRef.current.get(order.id);
      if (deadline === undefined || countdownNowMs < deadline) continue;

      autoTransferredIdsRef.current.add(order.id);
      offerDeadlinesRef.current.delete(order.id);
      if (selectedOrderId === order.id) {
        setSelectedOrderId(null);
      }
      if (newIncomingOrderAlert?.id === order.id) {
        setNewIncomingOrderAlert(null);
      }
      void onRejectIncomingOrder(order, activeCourier)
        .then(() => {
          setFeedback({
            type: 'error',
            text: `انتهت مهلة الـ ${OFFER_COUNTDOWN_SECONDS} ثانية للمشوار ${order.trackingCode} — تم تحويله تلقائياً لكابتن آخر.`,
          });
        })
        .catch((err) => {
          setFeedback({
            type: 'error',
            text:
              err instanceof Error
                ? err.message
                : `انتهت مهلة المشوار ${order.trackingCode} وتعذر تحويله تلقائياً.`,
          });
        });
    }
  }, [
    isCaptainReceivingOffers,
    activeCourier,
    incomingOrders,
    countdownNowMs,
    selectedOrderId,
    newIncomingOrderAlert?.id,
    onRejectIncomingOrder,
  ]);

  // Auto Live GPS Position Sync (throttled every 15s and >= ~55m movement)
  useEffect(() => {
    if (
      !autoGpsEnabled ||
      !user ||
      !captainAccount ||
      !activeCourier ||
      !captainSession ||
      activeCourier.isSuspended
    ) {
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError('المتصفح الحالي لا يدعم خدمة تحديد الموقع GPS.');
      setAutoGpsEnabled(false);
      return;
    }

    setGpsError(null);
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const now = Date.now();
        const last = lastGpsSyncRef.current;

        const movedEnough =
          !last ||
          Math.abs(lat - last.lat) >= 0.0005 ||
          Math.abs(lng - last.lng) >= 0.0005;
        const intervalElapsed = !last || now - last.timestamp >= 15000;

        if (movedEnough && intervalElapsed) {
          lastGpsSyncRef.current = { lat, lng, timestamp: now };
          void onUpdateStatusOrLocation(activeCourier, {
            isAvailable: activeCourier.isAvailable,
            currentLat: lat,
            currentLng: lng,
          }).catch(() => {});
        }
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError('تم رفض صلاحية الوصول للموقع (GPS). يمكنك تحديد مقاطعتك يدوياً من تبويب ملفي.');
        } else {
          setGpsError('تعذر التقاط إشارة GPS حالياً.');
        }
        setAutoGpsEnabled(false);
      },
      {
        enableHighAccuracy: true,
        maximumAge: 10000,
        timeout: 15000,
      }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [
    autoGpsEnabled,
    user,
    captainAccount,
    activeCourier,
    captainSession,
    onUpdateStatusOrLocation,
  ]);

  const handleOneTapGpsCheckIn = () => {
    if (!activeCourier) return;
    if (activeCourier.isSuspended) {
      setFeedback({
        type: 'error',
        text: 'الحساب معلق، يرجى التواصل مع الإدارة.',
      });
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError('المتصفح الحالي لا يدعم GPS.');
      return;
    }
    setBusyDuty(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        lastGpsSyncRef.current = { lat, lng, timestamp: Date.now() };
        void handleUpdateCaptainCoords(lat, lng, 'موقع GPS الحالي');
      },
      () => {
        setBusyDuty(false);
        setGpsError('تعذر تحديد موقعك عبر GPS. يرجى السماح بصلاحية الموقع أو اختيار المقاطعة يدوياً.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleToggleDuty = async () => {
    if (!activeCourier) return;
    if (activeCourier.isSuspended) {
      setFeedback({
        type: 'error',
        text: 'الحساب معلق، يرجى التواصل مع الإدارة.',
      });
      return;
    }
    setBusyDuty(true);
    setFeedback(null);
    try {
      await onUpdateStatusOrLocation(activeCourier, {
        isAvailable: !activeCourier.isAvailable,
        currentLat: activeCourier.currentLat,
        currentLng: activeCourier.currentLng,
      });
      setFeedback({
        type: 'success',
        text: !activeCourier.isAvailable
          ? 'تم تفعيل حالة الاتصال — حسابك متاح الآن لاستلام طلبات cargo في نواكشوط.'
          : 'تم تحويل حالتك إلى غير متصل (في استراحة).',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'تعذر تحديث حالة الاتصال حالياً.',
      });
    } finally {
      setBusyDuty(false);
    }
  };

  const handleUpdateCaptainCoords = async (
    lat: number,
    lng: number,
    areaName: string
  ) => {
    if (!activeCourier) return;
    if (activeCourier.isSuspended) {
      setFeedback({
        type: 'error',
        text: 'الحساب معلق، يرجى التواصل مع الإدارة.',
      });
      return;
    }
    setBusyDuty(true);
    setFeedback(null);
    try {
      await onUpdateStatusOrLocation(activeCourier, {
        isAvailable: activeCourier.isAvailable,
        currentLat: lat,
        currentLng: lng,
      });
      setFeedback({
        type: 'success',
        text: `تم تحديث موقعك الحالي على خريطة عمليات cargo إلى: ${areaName}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'تعذر تحديث الموقع.',
      });
    } finally {
      setBusyDuty(false);
    }
  };

  const handleOrderStepAction = async (
    order: DeliveryOrder,
    nextStatus: OrderStatus
  ) => {
    if (!activeCourier) return;
    if (
      order.status === 'pending' &&
      nextStatus === 'picked_up' &&
      activeCourier.isSuspended
    ) {
      setFeedback({
        type: 'error',
        text: 'الحساب معلق، يرجى التواصل مع الإدارة.',
      });
      return;
    }
    setBusyOrderId(order.id);
    setFeedback(null);
    try {
      if (order.status === 'pending' && nextStatus === 'picked_up') {
        offerDeadlinesRef.current.delete(order.id);
        await onAcceptIncomingOrder(order, activeCourier);
        if (newIncomingOrderAlert?.id === order.id) {
          setNewIncomingOrderAlert(null);
        }
      } else {
        await onAdvanceOrder(order);
      }
      const expectedCommission =
        nextStatus === 'delivered' && commissionRatePercent > 0 && order.priceSar > 0
          ? Math.max(1, Math.round((order.priceSar * commissionRatePercent) / 100))
          : 0;
      const stageText =
        nextStatus === 'picked_up'
          ? `تم قبول الطلب ${order.trackingCode} وتعيينه لك والانطلاق للاستلام.`
          : nextStatus === 'in_transit'
            ? `تم تأكيد استلام الشحنة ${order.trackingCode} — في الطريق للعميل.`
            : expectedCommission > 0
              ? `تم إتمام تسليم الطلب ${order.trackingCode} بنجاح، واقتطاع عمولة الإدارة (${expectedCommission} ${CURRENCY_LABEL}) من المحفظة.`
              : `تم إتمام تسليم الطلب ${order.trackingCode} بنجاح.`;

      setFeedback({ type: 'success', text: stageText });
      setSelectedOrderId(order.id);
      setIsTripCardMinimized(false);
      if (nextStatus === 'delivered') {
        setDrawerSection('completed');
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'تعذر تحديث حالة الرحلة.',
      });
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleRejectOrderAction = async (order: DeliveryOrder) => {
    if (!activeCourier || order.status !== 'pending') return;
    setBusyOrderId(order.id);
    setFeedback(null);
    try {
      autoTransferredIdsRef.current.add(order.id);
      offerDeadlinesRef.current.delete(order.id);
      await onRejectIncomingOrder(order, activeCourier);
      if (selectedOrderId === order.id) {
        setSelectedOrderId(null);
      }
      if (newIncomingOrderAlert?.id === order.id) {
        setNewIncomingOrderAlert(null);
      }
      setFeedback({
        type: 'success',
        text: `تم رفض المشوار ${order.trackingCode} وتحويله لكابتن آخر.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'تعذر رفض الطلب حالياً.',
      });
    } finally {
      setBusyOrderId(null);
    }
  };

  const renderVehicleGlyph = (vehicleType: Courier['vehicleType']) => {
    if (vehicleType === 'motorcycle') {
      return (
        <span
          role="img"
          aria-label="دراجة نارية"
          className="text-base leading-none shrink-0"
        >
          🏍️
        </span>
      );
    }
    return <Car className="w-4 h-4 shrink-0" aria-hidden="true" />;
  };

  if (isLoadingCaptainAccount) {
    return (
      <section className="py-16 bg-slate-50">
        <div className="max-w-md mx-auto px-4">
          <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-4">
            <div className="h-6 w-40 bg-slate-200 rounded animate-pulse mx-auto" />
            <div className="h-12 bg-slate-100 rounded-lg animate-pulse" />
            <div className="h-12 bg-slate-100 rounded-lg animate-pulse" />
          </div>
        </div>
      </section>
    );
  }

  // Require personal Captain account + verified cargo WhatsApp OTP session
  if (!user || !captainAccount || !activeCourier || !captainSession) {
    return (
      <section className="py-6 sm:py-10 lg:py-14 bg-slate-50 min-h-[calc(100dvh-4rem)] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          {/* Branded Driver Cockpit Panel */}
          <div className="lg:col-span-5 relative overflow-hidden bg-slate-900 text-white rounded-3xl p-6 sm:p-8 flex flex-col justify-between gap-8 border border-slate-800">
            <svg
              aria-hidden="true"
              viewBox="0 0 400 280"
              className="pointer-events-none absolute -bottom-12 -left-12 w-72 h-56 opacity-[0.09]"
            >
              <path
                d="M10 250 Q 90 160 180 185 T 390 40"
                fill="none"
                stroke="#2dd4bf"
                strokeWidth="3"
                strokeDasharray="10 8"
                strokeLinecap="round"
              />
              <circle cx="10" cy="250" r="8" fill="#2dd4bf" />
              <circle cx="180" cy="185" r="5" fill="#ffffff" />
              <circle cx="390" cy="40" r="9" fill="#2dd4bf" />
              <path
                d="M60 270 Q 150 90 290 120 T 400 10"
                fill="none"
                stroke="#94a3b8"
                strokeWidth="1.5"
              />
            </svg>

            <div className="relative space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-teal-400">
                  <Building2 className="w-4 h-4 shrink-0" />
                  <span>cargo · بوابة الكباتن</span>
                </div>
                <button
                  type="button"
                  onClick={onExitCaptain}
                  className="text-xs text-slate-300 hover:text-white inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                  <span>واجهة العميل</span>
                </button>
              </div>

              <div className="space-y-3">
                <h1 className="text-2xl sm:text-3xl font-bold leading-snug tracking-tight text-balance">
                  مساحة عمل الكابتن الميدانية في نواكشوط
                </h1>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  كل كابتن يمتلك حساباً مستقلاً ومخصصاً لرحلاته ومحفظته فقط، مع توثيق الدخول عبر رمز تحقق (OTP) مرسل إلى واتساب الكابتن باسم شركة{' '}
                  <strong className="text-white font-mono">cargo</strong>.
                </p>
              </div>
            </div>

            <div className="relative grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-3 pt-6 border-t border-slate-800">
              <div className="flex items-start gap-3">
                <span className="w-8 h-8 rounded-xl bg-teal-500/15 text-teal-300 flex items-center justify-center shrink-0">
                  <Navigation className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white">توجيه وخريطة مباشرة</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">مسار واضح من الاستلام للتسليم</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-300 flex items-center justify-center shrink-0">
                  <BellRing className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white">تنبيه فوري ومهلة 30 ثانية</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">رنين متكرر للقبول أو التحويل التلقائي</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="w-8 h-8 rounded-xl bg-slate-700/80 text-slate-200 flex items-center justify-center shrink-0">
                  <Wallet className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white">محفظة وعمولات شفافة</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">متابعة الرصيد والشحن لحظياً</p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm flex flex-col">
            {/* Segmented Switch: Existing Captain Login vs New Personal Captain Registration */}
            <div className="p-3.5 border-b border-slate-200 bg-slate-50/70">
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-200/70 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('login');
                    setOtpError(null);
                  }}
                  className={`py-2.5 px-3 text-xs font-semibold rounded-md transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer min-h-[44px] ${
                    authTab === 'login'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <KeyRound className="w-4 h-4" />
                  <span>دخول كابتن مسجل</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('register');
                    setOtpError(null);
                  }}
                  className={`py-2.5 px-3 text-xs font-semibold rounded-md transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer min-h-[44px] ${
                    authTab === 'register'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <UserPlus className="w-4 h-4" />
                  <span>تسجيل حساب كابتن جديد</span>
                </button>
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-5">
              {/* Step Banner for Google Auth Identity */}
              {!user ? (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-amber-950">
                        الخطوة 1: ربط الجلسة بحسابك الشخصي
                      </p>
                      <p className="text-xs text-amber-900 leading-relaxed">
                        {verifiedPendingSession
                          ? `تم التحقق من رقم الواتساب (${verifiedPendingSession.phone}) عبر cargo بنجاح! سجل الدخول بحساب جوجل الآن لفتح ملفك الخاص.`
                          : 'سجل الدخول بحساب جوجل الخاص بك لعزل بياناتك وطلباتك عن باقي الكباتن، مع تأكيد رقم الواتساب عبر شركة cargo.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onSignIn()}
                    className="w-full min-h-[44px] px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>تسجيل الدخول بحساب جوجل</span>
                  </button>
                </div>
              ) : (
                <div className="px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-700">
                    الحساب النشط:{' '}
                    <strong className="text-slate-900">
                      {user.displayName || user.email}
                    </strong>
                  </span>
                  {captainAccount ? (
                    <span className="font-semibold text-teal-700">
                      مرتبط بكابتن ({captainAccount.phone})
                    </span>
                  ) : (
                    <span className="text-slate-500">لا يوجد ملف كابتن مرتبط بعد</span>
                  )}
                </div>
              )}

              {otpError && (
                <div className="px-4 py-3 rounded-xl border border-red-200 bg-red-50 text-xs text-red-800 leading-relaxed">
                  {otpError}
                </div>
              )}

              {authTab === 'login' ? (
                <form onSubmit={handleVerifyLoginOtp} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      رقم الواتساب المسجل للكابتن
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="tel"
                        dir="ltr"
                        required
                        value={loginPhone}
                        onChange={(e) => setLoginPhone(e.target.value)}
                        placeholder="+222 22 12 34 56"
                        className="flex-1 px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:border-teal-700"
                      />
                      <button
                        type="button"
                        disabled={otpBusy || cooldownSec > 0}
                        onClick={() => void requestWhatsAppOtp(loginPhone, 'login')}
                        className="min-h-[44px] px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
                      >
                        <MessageCircle className="w-4 h-4 shrink-0" />
                        <span>
                          {cooldownSec > 0
                            ? `إعادة الإرسال (${cooldownSec}ث)`
                            : 'إرسال OTP عبر واتساب cargo'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {otpDispatch && (
                    <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2 text-emerald-950 font-semibold">
                        <span>
                          {otpDispatch.mode === 'whatsapp_live'
                            ? `تم إرسال رمز التحقق عبر واتساب من شركة ${otpDispatch.companyName}`
                            : `معاينة رسالة واتساب من شركة ${otpDispatch.companyName}`}
                        </span>
                        <span className="font-mono" dir="ltr">
                          {otpDispatch.maskedPhone}
                        </span>
                      </div>

                      {otpDispatch.mode === 'whatsapp_preview' &&
                        otpDispatch.previewMessage && (
                          <div className="p-3 rounded-lg bg-white border border-emerald-200 text-slate-800 space-y-2">
                            <p className="leading-relaxed">{otpDispatch.previewMessage}</p>
                            {otpDispatch.previewCode && (
                              <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                                <span className="text-slate-500">
                                  وضع المعاينة التجريبي (قبل ربط مفتاح WhatsApp Cloud API):
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLoginOtpCode(otpDispatch.previewCode || '')
                                  }
                                  className="px-2.5 py-1 rounded border border-emerald-700 text-emerald-800 font-mono font-bold hover:bg-emerald-50 cursor-pointer"
                                >
                                  تعبئة الرمز {otpDispatch.previewCode}
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      رمز التحقق (6 أرقام)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      dir="ltr"
                      required
                      value={loginOtpCode}
                      onChange={(e) =>
                        setLoginOtpCode(e.target.value.replace(/[^0-9]/g, ''))
                      }
                      placeholder="123456"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-center text-lg tracking-[0.35em] font-mono font-bold focus:outline-none focus:border-teal-700"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={otpBusy || loginOtpCode.trim().length !== 6}
                    className="w-full min-h-[48px] px-5 py-3 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    {otpBusy
                      ? 'جاري التحقق...'
                      : 'تأكيد رمز واتساب والدخول لحسابي'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleCompleteRegistration} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-slate-700">
                        الاسم الكامل للكابتن
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={80}
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        placeholder="مثال: محمد سالم ولد أحمد"
                        className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-teal-700"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-slate-700">
                        الرقم الوطني (NNI)
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        required
                        minLength={4}
                        maxLength={30}
                        value={regNationalId}
                        onChange={(e) => setRegNationalId(e.target.value)}
                        placeholder="1234567890"
                        className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:border-teal-700"
                      />
                    </div>
                  </div>

                  {/* WhatsApp OTP Verification inside Registration */}
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-bold text-slate-900">
                        توثيق رقم الواتساب باسم شركة cargo
                      </label>
                      {regVerifiedSession && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>تم التحقق</span>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="tel"
                        dir="ltr"
                        required
                        disabled={Boolean(regVerifiedSession)}
                        value={regPhone}
                        onChange={(e) => setRegPhone(e.target.value)}
                        placeholder="+222 22 12 34 56"
                        className="flex-1 px-3 py-2.5 rounded-lg border border-slate-300 bg-white text-sm font-mono focus:outline-none focus:border-teal-700 disabled:bg-slate-100"
                      />
                      {!regVerifiedSession ? (
                        <button
                          type="button"
                          disabled={otpBusy || cooldownSec > 0}
                          onClick={() => void requestWhatsAppOtp(regPhone, 'register')}
                          className="min-h-[44px] px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <MessageCircle className="w-4 h-4" />
                          <span>
                            {cooldownSec > 0
                              ? `إعادة (${cooldownSec}ث)`
                              : 'إرسال OTP واتساب'}
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setRegVerifiedSession(null);
                            setRegOtpDispatch(null);
                            setRegOtpCode('');
                          }}
                          className="min-h-[44px] px-3 py-2 border border-slate-300 bg-white text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50 cursor-pointer"
                        >
                          تغيير الرقم
                        </button>
                      )}
                    </div>

                    {regOtpDispatch && !regVerifiedSession && (
                      <div className="space-y-2.5 pt-1">
                        {regOtpDispatch.mode === 'whatsapp_preview' &&
                          regOtpDispatch.previewMessage && (
                            <div className="p-2.5 rounded-lg bg-white border border-emerald-200 text-xs text-slate-700 space-y-1.5">
                              <p>{regOtpDispatch.previewMessage}</p>
                              {regOtpDispatch.previewCode && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRegOtpCode(regOtpDispatch.previewCode || '')
                                  }
                                  className="px-2 py-1 rounded border border-emerald-700 text-emerald-800 font-mono font-bold hover:bg-emerald-50 cursor-pointer"
                                >
                                  تعبئة الرمز {regOtpDispatch.previewCode}
                                </button>
                              )}
                            </div>
                          )}

                        <div className="flex gap-2">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            dir="ltr"
                            value={regOtpCode}
                            onChange={(e) =>
                              setRegOtpCode(e.target.value.replace(/[^0-9]/g, ''))
                            }
                            placeholder="رمز OTP (6 أرقام)"
                            className="flex-1 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono font-bold text-center tracking-widest focus:outline-none focus:border-teal-700"
                          />
                          <button
                            type="button"
                            disabled={otpBusy || regOtpCode.trim().length !== 6}
                            onClick={() => void handleVerifyRegistrationOtp()}
                            className="min-h-[44px] px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold rounded-lg cursor-pointer"
                          >
                            تأكيد الرمز
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-slate-700">
                        فئة المركبة
                      </label>
                      <select
                        value={regVehicleType}
                        onChange={(e) =>
                          setRegVehicleType(e.target.value as VehicleType)
                        }
                        className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:border-teal-700"
                      >
                        <option value="motorcycle">دراجة نارية 🏍️</option>
                        <option value="sedan">سيارة توصيل</option>
                        <option value="van">مركبة نقل كبيرة</option>
                      </select>
                      <p className="text-[11px] text-slate-500">
                        يُمنح لك معرف تلقائي يبدأ بـ{' '}
                        <span className="font-mono font-bold text-teal-800">
                          {regVehicleType === 'motorcycle' ? 'M' : 'V'}
                        </span>{' '}
                        متبوعاً بـ 4 أرقام لتوجيه المشاوير من الإدارة.
                      </p>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-slate-700">
                        مقاطعة التغطية في نواكشوط
                      </label>
                      <select
                        value={regCityArea}
                        onChange={(e) => setRegCityArea(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:border-teal-700"
                      >
                        {NOUAKCHOTT_DISTRICTS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-slate-700">
                        نوع وطراز السيارة / الدراجة
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={80}
                        value={regVehicleModel}
                        onChange={(e) => setRegVehicleModel(e.target.value)}
                        placeholder="مثال: Toyota Corolla أو Honda 125"
                        className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-teal-700"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-slate-700">
                        رقم اللوحة
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        required
                        minLength={2}
                        maxLength={30}
                        value={regPlateNumber}
                        onChange={(e) => setRegPlateNumber(e.target.value)}
                        placeholder="1234 AA 00"
                        className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:border-teal-700"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isRegistering || !user || !regVerifiedSession}
                    className="w-full min-h-[48px] px-5 py-3 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    {isRegistering
                      ? 'جاري إنشاء حسابك الخاص...'
                      : 'إنشاء حساب الكابتن الخاص في شركة cargo'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    );
  }

  const mapTripOrder =
    focusedOrder &&
    focusedOrder.status !== 'delivered' &&
    focusedOrder.status !== 'cancelled'
      ? focusedOrder
      : null;

  const mapsApiUnavailable =
    quotaExceeded ||
    apiStatus === APILoadingStatus.FAILED ||
    apiStatus === APILoadingStatus.AUTH_FAILURE;

  const projectToFallbackPercent = (lat: number, lng: number) => {
    const latOffset = lat - activeCourier.currentLat;
    const lngOffset = lng - activeCourier.currentLng;
    const x = Math.max(12, Math.min(88, 50 + lngOffset * 520));
    const y = Math.max(16, Math.min(80, 50 - latOffset * 520));
    return { x, y };
  };

  const pickupFallbackPos = mapTripOrder
    ? projectToFallbackPercent(mapTripOrder.pickupLat, mapTripOrder.pickupLng)
    : null;
  const dropoffFallbackPos = mapTripOrder
    ? projectToFallbackPercent(mapTripOrder.dropoffLat, mapTripOrder.dropoffLng)
    : null;

  const captainVehicleLabel =
    VEHICLE_OPTIONS.find((v) => v.id === activeCourier.vehicleType)?.label ??
    activeCourier.vehicleLabel;

  const focusedServiceLabel = mapTripOrder
    ? SERVICE_OPTIONS.find((s) => s.id === mapTripOrder.serviceType)?.label ??
      'توصيل'
    : null;

  return (
    <div className="relative h-[calc(100dvh-4rem)] min-h-[440px] sm:min-h-[560px] w-full overflow-hidden bg-slate-100 select-none">
      {/* Full-Viewport Interactive Map Surface */}
      <div className="absolute inset-0 z-0">
        {mapsApiUnavailable ? (
          <div className="relative w-full h-full bg-slate-100 overflow-hidden">
            <svg
              className="absolute inset-0 w-full h-full"
              viewBox="0 0 1000 700"
              preserveAspectRatio="xMidYMid slice"
              aria-hidden="true"
            >
              <defs>
                <pattern
                  id="captain-grid"
                  width="50"
                  height="50"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M 50 0 L 0 0 0 50"
                    fill="none"
                    stroke="#e2e8f0"
                    strokeWidth="1"
                  />
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill="#f8fafc" />
              <rect width="100%" height="100%" fill="url(#captain-grid)" />
              <path
                d="M 0 360 Q 340 310 500 350 T 1000 320"
                fill="none"
                stroke="#cbd5e1"
                strokeWidth="10"
                strokeLinecap="round"
              />
              <path
                d="M 480 0 Q 510 260 500 350 T 530 700"
                fill="none"
                stroke="#cbd5e1"
                strokeWidth="8"
                strokeLinecap="round"
              />
              <path
                d="M 140 120 Q 350 220 680 540"
                fill="none"
                stroke="#e2e8f0"
                strokeWidth="5"
                strokeLinecap="round"
              />
              {pickupFallbackPos && dropoffFallbackPos && (
                <line
                  x1={pickupFallbackPos.x * 10}
                  y1={pickupFallbackPos.y * 7}
                  x2={dropoffFallbackPos.x * 10}
                  y2={dropoffFallbackPos.y * 7}
                  stroke="#0f766e"
                  strokeWidth="5"
                  strokeDasharray="10 8"
                  strokeLinecap="round"
                />
              )}
            </svg>

            <div className="absolute top-[24%] right-[22%] text-[11px] font-semibold text-slate-400 pointer-events-none">
              تفرغ زينة
            </div>
            <div className="absolute top-[28%] left-[24%] text-[11px] font-semibold text-slate-400 pointer-events-none">
              لكصر
            </div>
            <div className="absolute bottom-[28%] left-[20%] text-[11px] font-semibold text-slate-400 pointer-events-none">
              عرفات
            </div>
            <div className="absolute bottom-[32%] right-[18%] text-[11px] font-semibold text-slate-400 pointer-events-none">
              الميناء
            </div>

            {mapTripOrder && pickupFallbackPos && dropoffFallbackPos && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedMapPin({ kind: 'pickup', order: mapTripOrder })
                  }
                  style={{
                    left: `${pickupFallbackPos.x}%`,
                    top: `${pickupFallbackPos.y}%`,
                  }}
                  className="absolute -translate-x-1/2 -translate-y-full z-10 flex flex-col items-center cursor-pointer"
                >
                  <span className="px-2 py-0.5 rounded bg-teal-700 text-white text-[10px] font-bold shadow mb-1 whitespace-nowrap">
                    استلام
                  </span>
                  <span className="w-4 h-4 rounded-full bg-teal-700 border-2 border-white shadow-md" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setSelectedMapPin({ kind: 'dropoff', order: mapTripOrder })
                  }
                  style={{
                    left: `${dropoffFallbackPos.x}%`,
                    top: `${dropoffFallbackPos.y}%`,
                  }}
                  className="absolute -translate-x-1/2 -translate-y-full z-10 flex flex-col items-center cursor-pointer"
                >
                  <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-bold shadow mb-1 whitespace-nowrap">
                    تسليم
                  </span>
                  <span className="w-4 h-4 rounded-full bg-slate-900 border-2 border-white shadow-md" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setSelectedMapPin({ kind: 'captain' })}
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 flex flex-col items-center cursor-pointer"
              aria-label="موقع الكابتن الحالي"
            >
              <span className="relative flex items-center justify-center">
                {activeCourier.isAvailable && (
                  <span className="absolute w-14 h-14 rounded-full bg-emerald-500/25 animate-ping" />
                )}
                <span
                  className={`relative w-12 h-12 rounded-full border-2 border-white shadow-xl flex items-center justify-center transition-colors ${
                    activeCourier.isAvailable
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-800 text-slate-200'
                  }`}
                >
                  {activeCourier.vehicleType === 'motorcycle' ? (
                    <span
                      role="img"
                      aria-label="دراجة نارية"
                      className="text-xl leading-none"
                    >
                      🏍️
                    </span>
                  ) : (
                    <Car className="w-5 h-5" />
                  )}
                </span>
              </span>
              <span className="mt-1.5 px-2.5 py-0.5 rounded-md bg-slate-900/90 text-white text-[11px] font-semibold shadow whitespace-nowrap">
                {activeCourier.name}
              </span>
            </button>
          </div>
        ) : (
          <GoogleMap
            mapId="DEMO_MAP_ID"
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            defaultCenter={{
              lat: activeCourier.currentLat || NOUAKCHOTT_CENTER.lat,
              lng: activeCourier.currentLng || NOUAKCHOTT_CENTER.lng,
            }}
            defaultZoom={13}
            gestureHandling="greedy"
            disableDefaultUI={true}
            zoomControl={true}
            className="w-full h-full"
            onClick={() => setSelectedMapPin(null)}
          >
            <CaptainMapViewportSync
              lat={activeCourier.currentLat}
              lng={activeCourier.currentLng}
              recenterNonce={recenterNonce}
              focusedOrder={mapTripOrder}
            />
            <CaptainRouteOverlay
              focusedOrder={mapTripOrder}
              vehicleType={activeCourier.vehicleType}
            />

            <AdvancedMarker
              position={{
                lat: activeCourier.currentLat,
                lng: activeCourier.currentLng,
              }}
              title={activeCourier.name}
              zIndex={40}
              onClick={() => setSelectedMapPin({ kind: 'captain' })}
            >
              <div className="relative flex flex-col items-center">
                {activeCourier.isAvailable && (
                  <span className="absolute -inset-1.5 rounded-full bg-emerald-500/30 animate-ping pointer-events-none" />
                )}
                <div
                  className={`relative w-12 h-12 rounded-full border-2 border-white shadow-xl flex items-center justify-center ${
                    activeCourier.isAvailable
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-800 text-slate-200'
                  }`}
                >
                  {activeCourier.vehicleType === 'motorcycle' ? (
                    <span
                      role="img"
                      aria-label="دراجة نارية"
                      className="text-xl leading-none"
                    >
                      🏍️
                    </span>
                  ) : (
                    <Car className="w-5 h-5" />
                  )}
                </div>
              </div>
            </AdvancedMarker>

            {mapTripOrder && (
              <>
                <AdvancedMarker
                  position={{
                    lat: mapTripOrder.pickupLat,
                    lng: mapTripOrder.pickupLng,
                  }}
                  title={`استلام: ${mapTripOrder.pickupAddress}`}
                  zIndex={30}
                  onClick={() =>
                    setSelectedMapPin({ kind: 'pickup', order: mapTripOrder })
                  }
                >
                  <Pin
                    background="#0f766e"
                    borderColor="#ffffff"
                    glyphColor="#ffffff"
                    glyph="من"
                  />
                </AdvancedMarker>

                <AdvancedMarker
                  position={{
                    lat: mapTripOrder.dropoffLat,
                    lng: mapTripOrder.dropoffLng,
                  }}
                  title={`تسليم: ${mapTripOrder.dropoffAddress}`}
                  zIndex={30}
                  onClick={() =>
                    setSelectedMapPin({ kind: 'dropoff', order: mapTripOrder })
                  }
                >
                  <Pin
                    background="#0f172a"
                    borderColor="#ffffff"
                    glyphColor="#ffffff"
                    glyph="إلى"
                  />
                </AdvancedMarker>
              </>
            )}

            {selectedMapPin?.kind === 'captain' && (
              <InfoWindow
                position={{
                  lat: activeCourier.currentLat,
                  lng: activeCourier.currentLng,
                }}
                onCloseClick={() => setSelectedMapPin(null)}
              >
                <div className="text-right p-1 space-y-1 min-w-[170px]" dir="rtl">
                  <p className="text-xs font-bold text-slate-900">
                    {activeCourier.name}
                  </p>
                  <p className="text-[11px] text-teal-800 font-semibold">
                    شركة cargo ·{' '}
                    {activeCourier.isAvailable ? 'متصل الآن' : 'غير متصل'}
                  </p>
                  <p
                    className="text-[11px] font-mono text-slate-500 tabular-nums"
                    dir="ltr"
                  >
                    {activeCourier.currentLat.toFixed(4)},{' '}
                    {activeCourier.currentLng.toFixed(4)}
                  </p>
                </div>
              </InfoWindow>
            )}

            {selectedMapPin?.kind === 'pickup' && (
              <InfoWindow
                position={{
                  lat: selectedMapPin.order.pickupLat,
                  lng: selectedMapPin.order.pickupLng,
                }}
                onCloseClick={() => setSelectedMapPin(null)}
              >
                <div className="text-right p-1 space-y-1 min-w-[180px]" dir="rtl">
                  <p className="text-xs font-bold text-teal-800">
                    نقطة الاستلام ({selectedMapPin.order.trackingCode})
                  </p>
                  <p className="text-[11px] text-slate-700">
                    {selectedMapPin.order.pickupAddress}
                  </p>
                </div>
              </InfoWindow>
            )}

            {selectedMapPin?.kind === 'dropoff' && (
              <InfoWindow
                position={{
                  lat: selectedMapPin.order.dropoffLat,
                  lng: selectedMapPin.order.dropoffLng,
                }}
                onCloseClick={() => setSelectedMapPin(null)}
              >
                <div className="text-right p-1 space-y-1 min-w-[180px]" dir="rtl">
                  <p className="text-xs font-bold text-slate-900">
                    وجهة التسليم ({selectedMapPin.order.trackingCode})
                  </p>
                  <p className="text-[11px] text-slate-700">
                    {selectedMapPin.order.dropoffAddress}
                  </p>
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
        )}
      </div>

      {/* Floating Top Cockpit Bar (Frosted Glass HUD) */}
      <div className="absolute top-[max(0.75rem,env(safe-area-inset-top))] inset-x-2.5 sm:top-4 sm:inset-x-4 z-20 flex items-center justify-between gap-1.5 sm:gap-2 pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              setDrawerSection('menu');
              setIsDrawerOpen(true);
            }}
            className="relative min-h-[44px] sm:min-h-[46px] px-3 sm:px-4 py-2 bg-white/95 backdrop-blur-md hover:bg-white text-slate-900 border border-slate-200/90 rounded-2xl shadow-lg shadow-slate-900/5 flex items-center gap-1.5 sm:gap-2 transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap shrink-0"
            aria-label="فتح القائمة الجانبية"
          >
            <Menu className="w-5 h-5 text-slate-800 shrink-0" />
            <span className="text-xs sm:text-sm font-bold hidden sm:inline">القائمة</span>
            {incomingOrders.length > 0 && (
              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-amber-500 text-white text-[11px] font-bold font-mono inline-flex items-center justify-center tabular-nums">
                {incomingOrders.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setDrawerSection('wallet');
              setIsDrawerOpen(true);
            }}
            className={`min-h-[44px] sm:min-h-[46px] px-2.5 sm:px-3.5 py-2 bg-white/95 backdrop-blur-md hover:bg-white border rounded-2xl shadow-lg shadow-slate-900/5 flex items-center gap-1.5 sm:gap-2 transition-all active:scale-[0.98] cursor-pointer min-w-0 ${
              walletBalance < 0
                ? 'border-amber-300 text-amber-950'
                : 'border-slate-200/90 text-slate-900'
            }`}
            aria-label="عرض محفظة الرصيد"
          >
            <Wallet
              className={`w-4 h-4 shrink-0 ${
                walletBalance < 0 ? 'text-amber-600' : 'text-teal-700'
              }`}
            />
            <span className="text-[11px] sm:text-xs font-bold font-mono tabular-nums whitespace-nowrap truncate">
              {walletBalance.toLocaleString('ar-MR')}{' '}
              <span className="hidden min-[380px]:inline">{CURRENCY_LABEL}</span>
            </span>
          </button>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div
            className={`min-h-[44px] sm:min-h-[46px] px-2.5 sm:px-3.5 py-2 text-white border rounded-2xl shadow-lg shadow-slate-900/10 backdrop-blur-md flex items-center gap-1.5 sm:gap-2 ${
              isCourierSuspended
                ? 'bg-rose-950/95 border-rose-700'
                : activeCourier.isAvailable
                  ? 'bg-slate-900/95 border-emerald-700/70'
                  : 'bg-slate-900/90 border-slate-700/80'
            }`}
          >
            <Power
              className={`w-3.5 h-3.5 shrink-0 ${
                isCourierSuspended
                  ? 'text-rose-400'
                  : activeCourier.isAvailable
                    ? 'text-emerald-400'
                    : 'text-slate-400'
              }`}
              aria-hidden="true"
            />
            <span className="text-[11px] sm:text-xs font-bold whitespace-nowrap hidden min-[350px]:inline">
              {isCourierSuspended
                ? 'معلق'
                : activeCourier.isAvailable
                  ? 'متصل'
                  : 'متوقف'}
            </span>
          </div>

          <button
            type="button"
            disabled={busyDuty || isCourierSuspended}
            onClick={() => {
              setRecenterNonce((n) => n + 1);
              handleOneTapGpsCheckIn();
            }}
            title="تحديد موقعي الحالي عبر GPS وتوسيط الخريطة"
            aria-label="تحديد موقعي الحالي عبر GPS"
            className="min-h-[44px] w-[42px] sm:min-h-[46px] sm:w-[46px] bg-white/95 backdrop-blur-md hover:bg-white disabled:opacity-50 disabled:cursor-not-allowed text-slate-800 border border-slate-200/90 rounded-2xl shadow-lg shadow-slate-900/5 flex items-center justify-center transition-all active:scale-[0.96] cursor-pointer"
          >
            <LocateFixed
              className={`w-5 h-5 text-teal-700 ${busyDuty ? 'animate-spin' : ''}`}
            />
          </button>

          <button
            type="button"
            onClick={handleToggleSound}
            title={soundEnabled ? 'إيقاف التنبيه الصوتي' : 'تفعيل التنبيه الصوتي'}
            aria-label={soundEnabled ? 'إيقاف التنبيه الصوتي' : 'تفعيل التنبيه الصوتي'}
            className={`min-h-[44px] w-[42px] sm:min-h-[46px] sm:w-[46px] backdrop-blur-md border rounded-2xl shadow-lg shadow-slate-900/5 flex items-center justify-center transition-all active:scale-[0.96] cursor-pointer ${
              hasActivePendingRingOrder && soundEnabled
                ? 'bg-amber-50 border-amber-300 text-amber-700'
                : 'bg-white/95 hover:bg-white border-slate-200/90 text-slate-800'
            }`}
          >
            {soundEnabled ? (
              hasActivePendingRingOrder ? (
                <BellRing className="w-5 h-5 text-amber-600 animate-bounce" />
              ) : (
                <Bell className="w-5 h-5 text-teal-700" />
              )
            ) : (
              <BellOff className="w-5 h-5 text-slate-400" />
            )}
          </button>
        </div>
      </div>

      {/* Floating Compact Alerts */}
      <div className="absolute top-[74px] inset-x-3.5 sm:inset-x-4 z-20 flex flex-col items-center gap-2 pointer-events-none">
        {isCourierSuspended && (
          <div
            role="alert"
            className="pointer-events-auto w-full max-w-md px-4 py-3 rounded-2xl bg-rose-50/95 backdrop-blur-md border border-rose-200 shadow-lg shadow-slate-900/5 flex items-start gap-3 text-rose-950"
          >
            <ShieldAlert className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
            <div className="min-w-0 space-y-0.5">
              <p className="text-xs font-bold text-rose-950">
                الحساب معلق
              </p>
              <p className="text-[11px] text-rose-900 leading-relaxed">
                يرجى التواصل مع الإدارة.
              </p>
            </div>
          </div>
        )}

        {!isCourierSuspended && newIncomingOrderAlert && (() => {
          const alertCountdown = computeOfferCountdown(
            offerDeadlinesRef.current.get(newIncomingOrderAlert.id),
            countdownNowMs
          );
          return (
            <div
              className={`pointer-events-auto w-full max-w-md px-4 py-3 rounded-2xl backdrop-blur-md border shadow-lg shadow-slate-900/10 ${
                alertCountdown.isCritical
                  ? 'bg-rose-50/95 border-rose-300'
                  : 'bg-amber-50/95 border-amber-300'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-bold text-slate-950 truncate flex items-center gap-1.5">
                    {soundEnabled ? (
                      <BellRing className="w-3.5 h-3.5 text-amber-700 shrink-0 animate-bounce" />
                    ) : (
                      <BellOff className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    )}
                    <span className="truncate font-mono tabular-nums">
                      {newIncomingOrderAlert.trackingCode}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="font-mono text-teal-800 tabular-nums shrink-0">
                      {newIncomingOrderAlert.priceSar.toLocaleString('ar-MR')}{' '}
                      {CURRENCY_LABEL}
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-700 truncate">
                    {newIncomingOrderAlert.pickupAddress} ←{' '}
                    {newIncomingOrderAlert.dropoffAddress}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`px-2 py-1 rounded-xl font-mono font-bold text-xs tabular-nums ${
                      alertCountdown.isCritical
                        ? 'bg-rose-600 text-white animate-pulse'
                        : alertCountdown.isUrgent
                          ? 'bg-amber-600 text-white'
                          : 'bg-teal-700 text-white'
                    }`}
                  >
                    {alertCountdown.remainingSec} ث
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedOrderId(newIncomingOrderAlert.id);
                      setIsTripCardMinimized(false);
                      setNewIncomingOrderAlert(null);
                    }}
                    className="min-h-[40px] px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl shrink-0 cursor-pointer active:scale-[0.98] transition-all"
                  >
                    عرض
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {feedback && (
          <div
            className={`pointer-events-auto w-full max-w-md px-4 py-2.5 rounded-2xl backdrop-blur-md border shadow-lg shadow-slate-900/5 flex items-center justify-between gap-3 text-xs font-medium ${
              feedback.type === 'success'
                ? 'bg-emerald-50/95 border-emerald-200 text-emerald-900'
                : 'bg-red-50/95 border-red-200 text-red-900'
            }`}
          >
            <span className="truncate">{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="إغلاق الإشعار"
              className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-black/5 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {gpsError && (
          <div className="pointer-events-auto w-full max-w-md px-4 py-2.5 rounded-2xl bg-amber-50/95 backdrop-blur-md border border-amber-200 shadow-lg shadow-slate-900/5 flex items-center justify-between gap-3 text-xs text-amber-900">
            <span>{gpsError}</span>
            <button
              type="button"
              onClick={() => setGpsError(null)}
              aria-label="إغلاق تنبيه GPS"
              className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-amber-700 hover:text-amber-950 hover:bg-amber-900/5 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Floating Bottom Dock: Active/Incoming Trip Overlay + Main Activation Button */}
      <div className="absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] sm:bottom-5 inset-x-2.5 sm:inset-x-4 z-20 flex flex-col items-center gap-2.5 sm:gap-3 pointer-events-none">
        {mapTripOrder && !isTripCardMinimized && (
          <div className="pointer-events-auto w-full max-w-lg max-h-[56dvh] overflow-y-auto overscroll-contain bg-white/95 backdrop-blur-md border border-slate-200/90 rounded-3xl shadow-2xl shadow-slate-900/15 p-3.5 sm:p-5 space-y-3 sm:space-y-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p className="text-[11px] font-medium text-slate-600 flex flex-wrap items-center gap-1.5">
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {mapTripOrder.trackingCode}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="font-semibold text-teal-800">
                    {ORDER_STATUS_META[mapTripOrder.status].label}
                  </span>
                  {focusedServiceLabel && (
                    <>
                      <span className="text-slate-300">·</span>
                      <span>{focusedServiceLabel}</span>
                    </>
                  )}
                </p>
                <p className="text-base font-bold text-slate-900 truncate">
                  {mapTripOrder.customerName}
                </p>
                <p className="text-[11px] text-slate-500 flex items-center gap-1.5 tabular-nums">
                  <span>
                    {mapTripOrder.paymentMethod === 'cod' ? 'نقدي عند الاستلام' : 'دفع إلكتروني'}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span>{mapTripOrder.estimatedMinutes} دقيقة</span>
                </p>
              </div>

              <div className="flex items-start gap-2 shrink-0">
                <div className="text-left">
                  <p className="text-base sm:text-lg font-bold font-mono text-teal-800 tabular-nums leading-tight">
                    {mapTripOrder.priceSar.toLocaleString('ar-MR')}
                  </p>
                  <p className="text-[10px] font-semibold text-slate-500">
                    {CURRENCY_LABEL}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsTripCardMinimized(true)}
                  className="min-h-[36px] min-w-[36px] rounded-xl text-slate-400 hover:text-slate-800 hover:bg-slate-100 flex items-center justify-center cursor-pointer transition-colors"
                  aria-label="تصغير بطاقة الرحلة"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {mapTripOrder.status === 'pending' && !isCourierSuspended && (
              <OfferCountdownBar
                {...computeOfferCountdown(
                  offerDeadlinesRef.current.get(mapTripOrder.id),
                  countdownNowMs
                )}
                soundEnabled={soundEnabled}
              />
            )}

            {/* Labeled 4-stage trip progress */}
            <div className="grid grid-cols-4 gap-2 pt-0.5">
              {CAPTAIN_STAGE_STEPS.map((step, idx) => {
                const currentIdx =
                  ORDER_STATUS_META[mapTripOrder.status].stepIndex;
                const reached = idx <= currentIdx;
                const isCurrent = idx === currentIdx;
                return (
                  <div key={step.status} className="space-y-1">
                    <div
                      className={`h-1.5 rounded-full transition-colors ${
                        reached ? 'bg-teal-700' : 'bg-slate-200'
                      }`}
                    />
                    <p
                      className={`text-[10px] text-center truncate ${
                        isCurrent
                          ? 'font-bold text-teal-800'
                          : reached
                            ? 'font-medium text-slate-700'
                            : 'text-slate-400'
                      }`}
                    >
                      {idx === 0
                        ? 'طلب'
                        : idx === 1
                          ? 'استلام'
                          : idx === 2
                            ? 'بالطريق'
                            : 'تسليم'}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Vertical Pickup -> Dropoff Route Rail */}
            <div className="bg-slate-50/90 border border-slate-200/80 rounded-2xl px-3.5 py-3 space-y-2">
              <div className="flex items-stretch gap-3">
                <div className="flex flex-col items-center py-1 shrink-0" aria-hidden="true">
                  <span className="w-2.5 h-2.5 rounded-full border-2 border-teal-700 bg-white" />
                  <span className="w-px flex-1 min-h-[18px] border-r border-dashed border-slate-300 my-1" />
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-900" />
                </div>
                <div className="min-w-0 flex-1 space-y-2.5">
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold text-teal-800 leading-none mb-0.5">
                      الاستلام
                    </p>
                    <p className="text-xs font-medium text-slate-800 truncate">
                      {mapTripOrder.pickupAddress}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold text-slate-500 leading-none mb-0.5">
                      التسليم
                    </p>
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {mapTripOrder.dropoffAddress}
                    </p>
                  </div>
                </div>
              </div>
              {mapTripOrder.packageNotes && (
                <p className="text-[11px] text-amber-900 pt-2 border-t border-slate-200/80 truncate">
                  <span className="font-bold">ملاحظة:</span> {mapTripOrder.packageNotes}
                </p>
              )}
            </div>

            {/* Uniform Thumb-Zone Action Controls */}
            <div className="flex flex-wrap items-center gap-2">
              {mapTripOrder.status === 'pending' && (
                <>
                  <button
                    type="button"
                    disabled={busyOrderId === mapTripOrder.id || isCourierSuspended}
                    onClick={() =>
                      void handleOrderStepAction(mapTripOrder, 'picked_up')
                    }
                    className="flex-1 min-h-[48px] px-4 py-2.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-bold rounded-2xl shadow-sm transition-all active:scale-[0.98] cursor-pointer"
                  >
                    {isCourierSuspended
                      ? 'الحساب معلق — غير متاح'
                      : busyOrderId === mapTripOrder.id
                        ? 'جاري القبول...'
                        : 'قبول الرحلة'}
                  </button>
                  <button
                    type="button"
                    disabled={busyOrderId === mapTripOrder.id}
                    onClick={() => void handleRejectOrderAction(mapTripOrder)}
                    className="min-h-[48px] px-4 py-2.5 bg-red-50 hover:bg-red-100 border border-red-200 text-red-800 text-xs font-bold rounded-2xl inline-flex items-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>رفض</span>
                  </button>
                </>
              )}

              {mapTripOrder.status === 'picked_up' && (
                <button
                  type="button"
                  disabled={busyOrderId === mapTripOrder.id}
                  onClick={() =>
                    void handleOrderStepAction(mapTripOrder, 'in_transit')
                  }
                  className="flex-1 min-h-[48px] px-4 py-2.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-bold rounded-2xl shadow-sm transition-all active:scale-[0.98] cursor-pointer"
                >
                  {busyOrderId === mapTripOrder.id
                    ? 'جاري التحديث...'
                    : 'بدء التوصيل'}
                </button>
              )}

              {mapTripOrder.status === 'in_transit' && (
                <button
                  type="button"
                  disabled={busyOrderId === mapTripOrder.id}
                  onClick={() =>
                    void handleOrderStepAction(mapTripOrder, 'delivered')
                  }
                  className="flex-1 min-h-[48px] px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-bold rounded-2xl shadow-sm transition-all active:scale-[0.98] cursor-pointer"
                >
                  {busyOrderId === mapTripOrder.id
                    ? 'جاري الإتمام...'
                    : 'تأكيد التسليم'}
                </button>
              )}

              <a
                href={`tel:${mapTripOrder.customerPhone}`}
                className="min-h-[48px] px-3.5 py-2 border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-2xl inline-flex items-center gap-1.5 transition-all active:scale-[0.98]"
              >
                <Phone className="w-4 h-4 text-teal-700" />
                <span>اتصال</span>
              </a>

              <a
                href={`https://www.google.com/maps/dir/?api=1&origin=${mapTripOrder.pickupLat},${mapTripOrder.pickupLng}&destination=${mapTripOrder.dropoffLat},${mapTripOrder.dropoffLng}&travelmode=${
                  activeCourier.vehicleType === 'motorcycle'
                    ? 'two-wheeler'
                    : 'driving'
                }`}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[48px] px-3.5 py-2 border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-2xl inline-flex items-center gap-1.5 transition-all active:scale-[0.98]"
              >
                <ExternalLink className="w-4 h-4 text-slate-600" />
                <span>خرائط</span>
              </a>
            </div>
          </div>
        )}

        {mapTripOrder && isTripCardMinimized && (() => {
          const pillCountdown =
            mapTripOrder.status === 'pending' && !isCourierSuspended
              ? computeOfferCountdown(
                  offerDeadlinesRef.current.get(mapTripOrder.id),
                  countdownNowMs
                )
              : null;
          return (
            <button
              type="button"
              onClick={() => setIsTripCardMinimized(false)}
              className="pointer-events-auto w-full max-w-sm min-h-[48px] px-4 py-2.5 rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200/90 shadow-xl shadow-slate-900/10 text-xs font-bold text-slate-900 hover:bg-white flex items-center justify-between gap-3 transition-all active:scale-[0.98] cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <MapPin className="w-4 h-4 text-teal-700 shrink-0" />
                <span className="truncate">
                  {mapTripOrder.trackingCode} · {mapTripOrder.customerName}
                </span>
              </span>
              <span className="flex items-center gap-2 shrink-0">
                <span className="font-mono text-teal-800 tabular-nums">
                  {mapTripOrder.priceSar.toLocaleString('ar-MR')} {CURRENCY_LABEL}
                </span>
                {pillCountdown && (
                  <span
                    className={`px-2 py-0.5 rounded-lg font-mono font-bold text-[11px] tabular-nums ${
                      pillCountdown.isCritical
                        ? 'bg-rose-600 text-white animate-pulse'
                        : pillCountdown.isUrgent
                          ? 'bg-amber-600 text-white'
                          : 'bg-teal-700 text-white'
                    }`}
                  >
                    {pillCountdown.remainingSec} ث
                  </span>
                )}
              </span>
            </button>
          );
        })()}

        {/* Prominent Captain Activation Toggle Button */}
        {isCourierSuspended ? (
          <button
            type="button"
            disabled
            aria-disabled="true"
            className="pointer-events-auto w-full max-w-sm min-h-[54px] px-6 py-3.5 rounded-2xl shadow-xl border border-rose-600 bg-rose-700 text-white font-bold text-sm inline-flex items-center justify-center gap-2.5 cursor-not-allowed opacity-95"
          >
            <Ban className="w-5 h-5 shrink-0" />
            <span>الحساب معلق — يرجى التواصل مع الإدارة</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={busyDuty}
            onClick={() => void handleToggleDuty()}
            className={`pointer-events-auto w-full max-w-sm min-h-[54px] px-7 py-3.5 rounded-2xl shadow-xl border font-bold text-sm inline-flex items-center justify-center gap-2.5 transition-all active:scale-[0.98] cursor-pointer disabled:opacity-70 ${
              activeCourier.isAvailable
                ? 'bg-emerald-600 hover:bg-emerald-700 border-emerald-500 text-white shadow-emerald-900/20'
                : 'bg-slate-900 hover:bg-teal-800 border-slate-800 hover:border-teal-700 text-white shadow-slate-900/25'
            }`}
          >
            <Power className="w-5 h-5 shrink-0" />
            <span>
              {busyDuty
                ? 'جاري التحديث...'
                : activeCourier.isAvailable
                  ? 'متصل الآن · اضغط للإيقاف'
                  : 'تفعيل الكابتن — ابدأ العمل'}
            </span>
          </button>
        )}
      </div>

      {/* Collapsible Side Menu / Drawer */}
      {isDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-start"
          dir="rtl"
          role="dialog"
          aria-modal="true"
          aria-label="القائمة الجانبية للكابتن"
        >
          <div
            onClick={() => setIsDrawerOpen(false)}
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px] transition-opacity"
          />

          <aside className="relative z-10 w-[min(90vw,24rem)] bg-white h-[100dvh] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-2xl flex flex-col overflow-hidden">
            {/* Driver Profile Header */}
            <div className="bg-slate-900 text-white p-5 space-y-4 shrink-0">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <ResilientImage
                    src={activeCourier.avatarUrl}
                    alt={activeCourier.name}
                    fallbackType="courier"
                    fallbackLabel={activeCourier.name}
                    className="w-13 h-13 rounded-2xl object-cover ring-2 ring-teal-500/40 bg-slate-800 shrink-0"
                  />
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <p className="text-[11px] font-semibold text-teal-400">
                        cargo · حساب الكابتن
                      </p>
                      <span
                        className="font-mono text-[10px] font-bold tracking-wider px-1.5 py-0.5 rounded bg-teal-500/20 text-teal-200 border border-teal-400/30 tabular-nums"
                        dir="ltr"
                      >
                        {getEffectiveCaptainCode(activeCourier)}
                      </span>
                    </div>
                    <h2 className="text-base font-bold text-white truncate">
                      {activeCourier.name}
                    </h2>
                    <div className="flex items-center gap-2 text-xs text-slate-300">
                      <span className="inline-flex items-center gap-1">
                        {renderVehicleGlyph(activeCourier.vehicleType)}
                        <span>{captainVehicleLabel}</span>
                      </span>
                      <span className="text-slate-600">·</span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
                        {activeCourier.liveRating.toFixed(1)}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsDrawerOpen(false)}
                  className="min-h-[42px] min-w-[42px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer transition-colors"
                  aria-label="إغلاق القائمة الجانبية"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div
                className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl border ${
                  isCourierSuspended
                    ? 'bg-rose-950/80 border-rose-700'
                    : 'bg-slate-800/80 border-slate-700/80'
                }`}
              >
                <div className="flex items-center gap-2 text-xs min-w-0">
                  <Power
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isCourierSuspended
                        ? 'text-rose-400'
                        : activeCourier.isAvailable
                          ? 'text-emerald-400'
                          : 'text-slate-400'
                    }`}
                  />
                  <span className="font-semibold text-slate-100 truncate">
                    {isCourierSuspended
                      ? 'الحساب معلق إدارياً'
                      : activeCourier.isAvailable
                        ? 'متاح لاستقبال الطلبات'
                        : 'الحساب متوقف مؤقتاً'}
                  </span>
                </div>
                {isCourierSuspended ? (
                  <span className="text-[11px] font-bold text-rose-300 shrink-0">
                    معلق
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={busyDuty}
                    onClick={() => void handleToggleDuty()}
                    className={`min-h-[34px] px-3.5 py-1 rounded-xl text-xs font-bold transition-all active:scale-[0.98] cursor-pointer shrink-0 ${
                      activeCourier.isAvailable
                        ? 'bg-slate-700 hover:bg-slate-600 text-white'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    }`}
                  >
                    {activeCourier.isAvailable ? 'إيقاف' : 'تفعيل'}
                  </button>
                )}
              </div>
              {isCourierSuspended && (
                <p className="text-[11px] text-rose-200 bg-rose-950/60 border border-rose-800/80 rounded-xl px-3 py-2 leading-relaxed">
                  الحساب معلق، يرجى التواصل مع الإدارة.
                </p>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-5">
              {drawerSection === 'menu' ? (
                <>
                  {/* Hairline-Divided Financial Summary Strip */}
                  <div className="rounded-2xl bg-slate-50/90 border border-slate-200/80 overflow-hidden">
                    <div className="grid grid-cols-3 divide-x divide-x-reverse divide-slate-200/80">
                      <button
                        type="button"
                        onClick={() => setDrawerSection('wallet')}
                        className="p-3 text-right hover:bg-white transition-colors cursor-pointer"
                      >
                        <p className="text-[10px] font-semibold text-slate-500">
                          المحفظة
                        </p>
                        <p
                          className={`text-sm font-bold font-mono tabular-nums mt-1 leading-tight ${
                            walletBalance < 0 ? 'text-amber-800' : 'text-teal-800'
                          }`}
                        >
                          {walletBalance.toLocaleString('ar-MR')}
                        </p>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          {CURRENCY_LABEL}
                        </p>
                      </button>

                      <div className="p-3 text-right">
                        <p className="text-[10px] font-semibold text-slate-500">
                          الأرباح
                        </p>
                        <p className="text-sm font-bold font-mono text-slate-900 tabular-nums mt-1 leading-tight">
                          {totalEarnings.toLocaleString('ar-MR')}
                        </p>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          {CURRENCY_LABEL}
                        </p>
                      </div>

                      <div className="p-3 text-right">
                        <p className="text-[10px] font-semibold text-slate-500">
                          نقدي COD
                        </p>
                        <p className="text-sm font-bold font-mono text-emerald-700 tabular-nums mt-1 leading-tight">
                          {codCollectedTotal.toLocaleString('ar-MR')}
                        </p>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          {CURRENCY_LABEL}
                        </p>
                      </div>
                    </div>
                    <div className="px-3.5 py-2 border-t border-slate-200/80 bg-white/70 flex items-center justify-between text-[11px] text-slate-600 tabular-nums">
                      <span>عمولة المنصة: {commissionRatePercent}٪</span>
                      <span>
                        شحن {walletRecharged.toLocaleString('ar-MR')} · خصم{' '}
                        {walletCommissionDeducted.toLocaleString('ar-MR')}
                      </span>
                    </div>
                  </div>

                  {/* Clean Tap-List Navigation */}
                  <nav
                    className="rounded-2xl border border-slate-200/80 divide-y divide-slate-100 overflow-hidden bg-white"
                    aria-label="أقسام القائمة الجانبية"
                  >
                    <button
                      type="button"
                      onClick={() => setDrawerSection('wallet')}
                      className="w-full min-h-[56px] px-3.5 py-3 hover:bg-slate-50 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-3 text-sm font-bold text-slate-900">
                        <span className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                          <Wallet className="w-4.5 h-4.5" />
                        </span>
                        <span>المحفظة والعمولات</span>
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-teal-800 tabular-nums">
                          {walletBalance.toLocaleString('ar-MR')} {CURRENCY_LABEL}
                        </span>
                        <ChevronLeft className="w-4 h-4 text-slate-400" />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDrawerSection('incoming')}
                      className="w-full min-h-[56px] px-3.5 py-3 hover:bg-slate-50 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-3 text-sm font-bold text-slate-900">
                        <span className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                          <PackageCheck className="w-4.5 h-4.5" />
                        </span>
                        <span>الرحلات الواردة</span>
                      </span>
                      <span className="flex items-center gap-2">
                        <span
                          className={`text-xs font-mono font-bold tabular-nums ${
                            incomingOrders.length > 0
                              ? 'text-amber-700'
                              : 'text-slate-400'
                          }`}
                        >
                          {incomingOrders.length}
                        </span>
                        <ChevronLeft className="w-4 h-4 text-slate-400" />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDrawerSection('active')}
                      className="w-full min-h-[56px] px-3.5 py-3 hover:bg-slate-50 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-3 text-sm font-bold text-slate-900">
                        <span className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                          <Navigation className="w-4.5 h-4.5" />
                        </span>
                        <span>الرحلات النشطة</span>
                      </span>
                      <span className="flex items-center gap-2">
                        <span
                          className={`text-xs font-mono font-bold tabular-nums ${
                            activeTrips.length > 0
                              ? 'text-teal-700'
                              : 'text-slate-400'
                          }`}
                        >
                          {activeTrips.length}
                        </span>
                        <ChevronLeft className="w-4 h-4 text-slate-400" />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDrawerSection('completed')}
                      className="w-full min-h-[56px] px-3.5 py-3 hover:bg-slate-50 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-3 text-sm font-bold text-slate-900">
                        <span className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                          <CheckCircle2 className="w-4.5 h-4.5" />
                        </span>
                        <span>الرحلات المكتملة</span>
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-slate-600 tabular-nums">
                          {completedTrips.length}
                        </span>
                        <ChevronLeft className="w-4 h-4 text-slate-400" />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDrawerSection('profile')}
                      className="w-full min-h-[56px] px-3.5 py-3 hover:bg-slate-50 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-3 text-sm font-bold text-slate-900">
                        <span className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                          <UserRound className="w-4.5 h-4.5" />
                        </span>
                        <span>ملفي والمركبة والموقع</span>
                      </span>
                      <ChevronLeft className="w-4 h-4 text-slate-400" />
                    </button>
                  </nav>

                  {/* Field Controls */}
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold text-slate-500 px-1">
                      إعدادات الميدان
                    </p>
                    <div className="rounded-2xl border border-slate-200/80 divide-y divide-slate-100 overflow-hidden bg-white">
                      <button
                        type="button"
                        onClick={() => setAutoGpsEnabled((prev) => !prev)}
                        className="w-full min-h-[50px] px-3.5 py-2.5 hover:bg-slate-50 text-xs font-semibold text-slate-800 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2.5">
                          <LocateFixed
                            className={`w-4 h-4 ${
                              autoGpsEnabled ? 'text-emerald-600' : 'text-slate-400'
                            }`}
                          />
                          <span>تتبع GPS التلقائي بالميدان</span>
                        </span>
                        <span
                          className={`text-[11px] font-bold ${
                            autoGpsEnabled ? 'text-emerald-700' : 'text-slate-400'
                          }`}
                        >
                          {autoGpsEnabled ? 'مفعّل' : 'متوقف'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={handleToggleSound}
                        className="w-full min-h-[50px] px-3.5 py-2.5 hover:bg-slate-50 text-xs font-semibold text-slate-800 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2.5">
                          {soundEnabled ? (
                            <Bell className="w-4 h-4 text-teal-700" />
                          ) : (
                            <BellOff className="w-4 h-4 text-slate-400" />
                          )}
                          <span>نغمة تنبيه الرحلات الواردة</span>
                        </span>
                        <span
                          className={`text-[11px] font-bold ${
                            soundEnabled ? 'text-teal-700' : 'text-slate-400'
                          }`}
                        >
                          {soundEnabled ? 'يعمل' : 'صامت'}
                        </span>
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="space-y-4">
                  <button
                    type="button"
                    onClick={() => setDrawerSection('menu')}
                    className="min-h-[38px] inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 hover:text-teal-800 cursor-pointer"
                  >
                    <ArrowRight className="w-4 h-4" />
                    <span>العودة للقائمة</span>
                  </button>

                  {drawerSection !== 'profile' && isLoadingOrders ? (
                    <div className="space-y-3">
                      {[1, 2, 3].map((i) => (
                        <div
                          key={i}
                          className="h-24 bg-slate-100 rounded-2xl animate-pulse"
                        />
                      ))}
                    </div>
                  ) : drawerSection === 'incoming' ? (
                    incomingOrders.length === 0 ? (
                      <div className="py-12 text-center space-y-2">
                        <PackageCheck className="w-9 h-9 text-slate-300 mx-auto" />
                        <p className="text-sm font-bold text-slate-800">
                          لا توجد رحلات واردة حالياً
                        </p>
                        <p className="text-xs text-slate-500">
                          فعّل زر الاتصال في أسفل الخريطة لاستقبال الطلبات.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {incomingOrders.map((order) => {
                          const isAssignedToMe =
                            order.courierId === activeCourier.id;
                          return (
                            <div
                              key={order.id}
                              className="p-4 rounded-2xl border border-slate-200 bg-white shadow-sm space-y-3"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 space-y-0.5">
                                  <p className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5">
                                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                                      {order.trackingCode}
                                    </span>
                                    <span className="text-slate-300">·</span>
                                    <span className="inline-flex items-center gap-0.5 tabular-nums">
                                      <Clock className="w-3 h-3" />
                                      {order.estimatedMinutes} د
                                    </span>
                                    <span className="text-slate-300">·</span>
                                    <span
                                      className={`font-semibold ${
                                        isAssignedToMe
                                          ? 'text-teal-700'
                                          : 'text-amber-700'
                                      }`}
                                    >
                                      {isAssignedToMe ? 'موجه لك' : 'متاح'}
                                    </span>
                                  </p>
                                  <p className="text-sm font-bold text-slate-900 truncate">
                                    {order.customerName}
                                  </p>
                                </div>
                                <span className="text-sm font-mono font-bold text-teal-800 tabular-nums shrink-0">
                                  {order.priceSar.toLocaleString('ar-MR')}{' '}
                                  {CURRENCY_LABEL}
                                </span>
                              </div>

                              {!isCourierSuspended && (
                                <OfferCountdownBar
                                  {...computeOfferCountdown(
                                    offerDeadlinesRef.current.get(order.id),
                                    countdownNowMs
                                  )}
                                  soundEnabled={soundEnabled}
                                  compact
                                />
                              )}

                              <div className="flex items-stretch gap-2.5 bg-slate-50/80 rounded-xl px-3 py-2.5">
                                <div className="flex flex-col items-center py-0.5 shrink-0" aria-hidden="true">
                                  <span className="w-2 h-2 rounded-full border-2 border-teal-700 bg-white" />
                                  <span className="w-px flex-1 min-h-[12px] border-r border-dashed border-slate-300 my-0.5" />
                                  <span className="w-2 h-2 rounded-full bg-slate-900" />
                                </div>
                                <div className="min-w-0 flex-1 space-y-1 text-xs">
                                  <p className="text-slate-700 truncate">
                                    {order.pickupAddress}
                                  </p>
                                  <p className="font-semibold text-slate-900 truncate">
                                    {order.dropoffAddress}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={
                                    busyOrderId === order.id || isCourierSuspended
                                  }
                                  onClick={() => {
                                    void handleOrderStepAction(
                                      order,
                                      'picked_up'
                                    );
                                    setIsDrawerOpen(false);
                                  }}
                                  className="flex-1 min-h-[44px] px-3 py-2 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl transition-all active:scale-[0.98] cursor-pointer"
                                >
                                  {isCourierSuspended ? 'الحساب معلق' : 'قبول'}
                                </button>
                                <button
                                  type="button"
                                  disabled={busyOrderId === order.id}
                                  onClick={() =>
                                    void handleRejectOrderAction(order)
                                  }
                                  className="min-h-[44px] px-3.5 py-2 border border-red-200 bg-red-50 hover:bg-red-100 text-red-800 text-xs font-bold rounded-xl transition-all active:scale-[0.98] cursor-pointer"
                                >
                                  رفض
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedOrderId(order.id);
                                    setIsTripCardMinimized(false);
                                    setIsDrawerOpen(false);
                                  }}
                                  className="min-h-[44px] px-3 py-2 border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 transition-all active:scale-[0.98] cursor-pointer"
                                >
                                  خريطة
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )
                  ) : drawerSection === 'active' ? (
                    activeTrips.length === 0 ? (
                      <div className="py-12 text-center space-y-2">
                        <Navigation className="w-9 h-9 text-slate-300 mx-auto" />
                        <p className="text-sm font-bold text-slate-800">
                          لا توجد رحلات نشطة الآن
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {activeTrips.map((order) => {
                          const meta = ORDER_STATUS_META[order.status];
                          return (
                            <div
                              key={order.id}
                              className="p-4 rounded-2xl border border-slate-200 bg-white shadow-sm space-y-3"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 space-y-0.5">
                                  <p className="text-[11px] flex items-center gap-1.5">
                                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                                      {order.trackingCode}
                                    </span>
                                    <span className="text-slate-300">·</span>
                                    <span className="font-semibold text-teal-800">
                                      {meta.label}
                                    </span>
                                  </p>
                                  <p className="text-sm font-bold text-slate-900 truncate">
                                    {order.customerName}
                                  </p>
                                </div>
                                <span className="font-mono text-xs font-bold text-teal-800 tabular-nums">
                                  {order.routeProgress}٪
                                </span>
                              </div>

                              <div className="flex items-stretch gap-2.5 bg-slate-50/80 rounded-xl px-3 py-2.5">
                                <div className="flex flex-col items-center py-0.5 shrink-0" aria-hidden="true">
                                  <span className="w-2 h-2 rounded-full border-2 border-teal-700 bg-white" />
                                  <span className="w-px flex-1 min-h-[12px] border-r border-dashed border-slate-300 my-0.5" />
                                  <span className="w-2 h-2 rounded-full bg-slate-900" />
                                </div>
                                <div className="min-w-0 flex-1 space-y-1 text-xs">
                                  <p className="text-slate-700 truncate">
                                    {order.pickupAddress}
                                  </p>
                                  <p className="font-semibold text-slate-900 truncate">
                                    {order.dropoffAddress}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-2">
                                {order.status === 'picked_up' ? (
                                  <button
                                    type="button"
                                    disabled={busyOrderId === order.id}
                                    onClick={() =>
                                      void handleOrderStepAction(
                                        order,
                                        'in_transit'
                                      )
                                    }
                                    className="flex-1 min-h-[44px] px-3 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold rounded-xl transition-all active:scale-[0.98] cursor-pointer"
                                  >
                                    بدء التوصيل
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busyOrderId === order.id}
                                    onClick={() =>
                                      void handleOrderStepAction(
                                        order,
                                        'delivered'
                                      )
                                    }
                                    className="flex-1 min-h-[44px] px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl transition-all active:scale-[0.98] cursor-pointer"
                                  >
                                    تأكيد التسليم
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedOrderId(order.id);
                                    setIsTripCardMinimized(false);
                                    setIsDrawerOpen(false);
                                  }}
                                  className="min-h-[44px] px-3.5 py-2 border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 transition-all active:scale-[0.98] cursor-pointer"
                                >
                                  خريطة
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )
                  ) : drawerSection === 'completed' ? (
                    completedTrips.length === 0 ? (
                      <div className="py-12 text-center space-y-2">
                        <CheckCircle2 className="w-9 h-9 text-slate-300 mx-auto" />
                        <p className="text-sm font-bold text-slate-800">
                          لا توجد رحلات مكتملة بعد
                        </p>
                      </div>
                    ) : (
                      <div className="rounded-2xl border border-slate-200/80 divide-y divide-slate-100 overflow-hidden bg-white">
                        {completedTrips.map((order) => (
                          <div
                            key={order.id}
                            className="p-3.5 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <p className="text-[11px] font-mono font-bold text-slate-500 tabular-nums">
                                {order.trackingCode}
                              </p>
                              <p className="text-sm font-bold text-slate-900 truncate">
                                {order.customerName}
                              </p>
                              <p className="text-xs text-slate-500 truncate">
                                {order.dropoffAddress}
                              </p>
                            </div>
                            <div className="text-left shrink-0 space-y-0.5">
                              <p className="text-sm font-bold text-emerald-700 font-mono tabular-nums">
                                +{order.priceSar.toLocaleString('ar-MR')}{' '}
                                {CURRENCY_LABEL}
                              </p>
                              <p className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                                {order.paymentMethod === 'cod' ? (
                                  <>
                                    <Banknote className="w-3 h-3" />
                                    <span>نقدي</span>
                                  </>
                                ) : (
                                  <>
                                    <CreditCard className="w-3 h-3" />
                                    <span>بطاقة</span>
                                  </>
                                )}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )
                  ) : drawerSection === 'wallet' ? (
                    <div className="space-y-4">
                      <div
                        className={`p-5 rounded-2xl border space-y-3.5 ${
                          walletBalance < 0
                            ? 'bg-amber-50 border-amber-300'
                            : 'bg-slate-900 text-white border-slate-800 shadow-lg shadow-slate-900/15'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-xs font-semibold ${
                              walletBalance < 0 ? 'text-amber-900' : 'text-teal-300'
                            }`}
                          >
                            الرصيد الحالي
                          </span>
                          <span
                            className={`text-[11px] font-mono tabular-nums ${
                              walletBalance < 0 ? 'text-amber-800' : 'text-slate-300'
                            }`}
                          >
                            عمولة المنصة: {commissionRatePercent}٪
                          </span>
                        </div>

                        <p
                          className={`text-3xl font-bold font-mono tabular-nums leading-none ${
                            walletBalance < 0 ? 'text-amber-950' : 'text-white'
                          }`}
                        >
                          {walletBalance.toLocaleString('ar-MR')}{' '}
                          <span className="text-sm font-semibold opacity-80">
                            {CURRENCY_LABEL}
                          </span>
                        </p>

                        <div
                          className={`grid grid-cols-2 gap-3 pt-3 border-t text-xs tabular-nums ${
                            walletBalance < 0
                              ? 'border-amber-200 text-amber-900'
                              : 'border-slate-700/80 text-slate-300'
                          }`}
                        >
                          <div>
                            <span className="block text-[11px] opacity-75">
                              إجمالي الشحن
                            </span>
                            <strong className="font-mono text-sm">
                              +{walletRecharged.toLocaleString('ar-MR')}{' '}
                              {CURRENCY_LABEL}
                            </strong>
                          </div>
                          <div>
                            <span className="block text-[11px] opacity-75">
                              العمولات المقتطعة
                            </span>
                            <strong className="font-mono text-sm">
                              -{walletCommissionDeducted.toLocaleString('ar-MR')}{' '}
                              {CURRENCY_LABEL}
                            </strong>
                          </div>
                        </div>
                      </div>

                      <p className="text-xs text-slate-600 leading-relaxed px-1">
                        تظهر عمليات الشحن المضافة من الإدارة هنا فوراً، وتُقتطع عمولة المنصة ({commissionRatePercent}٪) تلقائياً عند إتمام كل رحلة.
                      </p>

                      <div className="space-y-2">
                        <p className="text-xs font-bold text-slate-900 px-1">
                          سجل حركات المحفظة ({walletTransactions.length})
                        </p>
                        {walletTransactions.length === 0 ? (
                          <div className="py-10 text-center border border-slate-200/80 rounded-2xl bg-slate-50/70 space-y-1.5">
                            <Wallet className="w-7 h-7 text-slate-300 mx-auto" />
                            <p className="text-xs font-semibold text-slate-700">
                              لا توجد حركات شحن أو عمولات مسجلة بعد
                            </p>
                          </div>
                        ) : (
                          <div className="rounded-2xl border border-slate-200/80 divide-y divide-slate-100 overflow-hidden bg-white">
                            {walletTransactions.map((tx) => {
                              const isTopup = tx.type === 'topup';
                              return (
                                <div key={tx.id} className="p-3.5 space-y-1">
                                  <div className="flex items-center justify-between gap-2">
                                    <span
                                      className={`text-xs font-bold ${
                                        isTopup ? 'text-emerald-700' : 'text-amber-800'
                                      }`}
                                    >
                                      {isTopup ? 'شحن رصيد' : 'اقتطاع عمولة'}
                                    </span>
                                    <span
                                      className={`text-sm font-mono font-bold tabular-nums ${
                                        isTopup ? 'text-emerald-700' : 'text-red-700'
                                      }`}
                                    >
                                      {isTopup ? '+' : '-'}
                                      {tx.amount.toLocaleString('ar-MR')}{' '}
                                      {CURRENCY_LABEL}
                                    </span>
                                  </div>
                                  <p className="text-xs text-slate-700">{tx.note}</p>
                                  <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 tabular-nums">
                                    <span>
                                      الرصيد بعد:{' '}
                                      <strong className="font-mono text-slate-800">
                                        {tx.balanceAfter.toLocaleString('ar-MR')}{' '}
                                        {CURRENCY_LABEL}
                                      </strong>
                                    </span>
                                    <span>
                                      {new Date(tx.createdAtMs).toLocaleDateString(
                                        'ar-MR',
                                        {
                                          month: 'short',
                                          day: 'numeric',
                                          hour: '2-digit',
                                          minute: '2-digit',
                                        }
                                      )}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="rounded-2xl border border-slate-200/80 divide-y divide-slate-100 overflow-hidden bg-white text-xs">
                        <div className="flex items-center justify-between px-4 py-3 bg-slate-50/70">
                          <span className="text-slate-600 font-semibold">
                            معرف الكابتن
                          </span>
                          <span
                            className="font-mono font-bold tracking-wider text-white bg-slate-900 px-2.5 py-1 rounded-md tabular-nums"
                            dir="ltr"
                          >
                            {getEffectiveCaptainCode(activeCourier)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between px-4 py-3">
                          <span className="text-slate-500">الشركة</span>
                          <span className="font-mono font-bold text-teal-800">
                            {captainAccount.companyName || 'cargo'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between px-4 py-3">
                          <span className="text-slate-500">المركبة</span>
                          <span className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                            {renderVehicleGlyph(activeCourier.vehicleType)}
                            <span>{activeCourier.vehicleLabel}</span>
                          </span>
                        </div>
                        <div className="flex items-center justify-between px-4 py-3">
                          <span className="text-slate-500">الواتساب</span>
                          <span
                            className="font-mono font-semibold text-slate-900 tabular-nums"
                            dir="ltr"
                          >
                            {activeCourierPrivate?.phone || captainAccount.phone}
                          </span>
                        </div>
                        {activeCourierPrivate && (
                          <>
                            <div className="flex items-center justify-between px-4 py-3">
                              <span className="text-slate-500">رقم اللوحة</span>
                              <span
                                className="font-mono font-semibold text-slate-900 tabular-nums"
                                dir="ltr"
                              >
                                {activeCourierPrivate.plateNumber}
                              </span>
                            </div>
                            <div className="flex items-center justify-between px-4 py-3">
                              <span className="text-slate-500">الرقم الوطني</span>
                              <span
                                className="font-mono font-semibold text-slate-900 tabular-nums"
                                dir="ltr"
                              >
                                {activeCourierPrivate.nationalId}
                              </span>
                            </div>
                          </>
                        )}
                      </div>

                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between px-1">
                          <p className="text-xs font-bold text-slate-900">
                            تحديث الموقع في نواكشوط
                          </p>
                          <span
                            className="text-[11px] font-mono text-slate-500 tabular-nums"
                            dir="ltr"
                          >
                            {activeCourier.currentLat.toFixed(4)},{' '}
                            {activeCourier.currentLng.toFixed(4)}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={busyDuty || isCourierSuspended}
                          onClick={() => {
                            setRecenterNonce((n) => n + 1);
                            handleOneTapGpsCheckIn();
                          }}
                          className="w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl border border-teal-700 bg-teal-50 hover:bg-teal-100 disabled:opacity-50 disabled:cursor-not-allowed text-teal-800 text-xs font-bold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
                        >
                          <LocateFixed className="w-4 h-4" />
                          <span>تحديد موقعي عبر GPS الآن</span>
                        </button>
                        <div className="grid grid-cols-2 gap-1.5">
                          {(nouakchottPlaces.length > 0
                            ? nouakchottPlaces.slice(0, 6)
                            : [
                                {
                                  id: 'center',
                                  district: 'وسط نواكشوط',
                                  lat: NOUAKCHOTT_CENTER.lat,
                                  lng: NOUAKCHOTT_CENTER.lng,
                                },
                                {
                                  id: 'tvz',
                                  district: 'تفرغ زينة',
                                  lat: 18.096,
                                  lng: -15.989,
                                },
                                {
                                  id: 'ksar',
                                  district: 'لكصر',
                                  lat: 18.095,
                                  lng: -15.951,
                                },
                                {
                                  id: 'arafat',
                                  district: 'عرفات',
                                  lat: 18.043,
                                  lng: -15.948,
                                },
                              ]
                          ).map((loc) => (
                            <button
                              key={loc.id}
                              type="button"
                              disabled={busyDuty || isCourierSuspended}
                              onClick={() => {
                                void handleUpdateCaptainCoords(
                                  loc.lat,
                                  loc.lng,
                                  loc.district
                                );
                                setRecenterNonce((n) => n + 1);
                              }}
                              className="min-h-[40px] px-2.5 py-1.5 text-xs font-medium rounded-xl border border-slate-200 bg-slate-50 hover:border-teal-700 hover:bg-teal-50/40 hover:text-teal-800 transition-colors cursor-pointer truncate"
                            >
                              {loc.district}
                            </button>
                          ))}
                        </div>
                      </div>

                      {courierReviews.length > 0 && (
                        <div className="space-y-2 pt-2 border-t border-slate-200">
                          <p className="text-xs font-bold text-slate-900 px-1">
                            تقييمات العملاء ({activeCourier.liveReviewCount})
                          </p>
                          <div className="rounded-2xl border border-slate-200/80 divide-y divide-slate-100 overflow-hidden bg-white">
                            {courierReviews.slice(0, 3).map((rev) => (
                              <div key={rev.id} className="p-3 space-y-1 text-xs">
                                <div className="flex items-center justify-between">
                                  <strong className="text-slate-900">
                                    {rev.authorName}
                                  </strong>
                                  <span className="font-mono font-semibold text-amber-600 tabular-nums inline-flex items-center gap-1">
                                    <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                                    {rev.courierRating}/٥
                                  </span>
                                </div>
                                <p className="text-slate-600">{rev.comment}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-200/80 bg-slate-50/90 grid grid-cols-2 gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setIsDrawerOpen(false);
                  void onCaptainLogout();
                }}
                className="min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>قفل الجلسة</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsDrawerOpen(false);
                  onExitCaptain();
                }}
                className="min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>واجهة العميل</span>
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
