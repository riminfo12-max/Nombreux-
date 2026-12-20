import type {
  CityLocation,
  Courier,
  OrderStatus,
  PricingConfig,
  PromoCode,
  ServiceType,
  StoreStatus,
  VehicleType,
} from '../types';

export const HERO_COURIER_IMAGE = '/src/assets/images/hero_delivery_courier_1797473604588.jpg';

export const NOUAKCHOTT_CENTER = {
  lat: 18.0735,
  lng: -15.9582,
} as const;

export const CURRENCY_LABEL = 'أوقية';

export const DEFAULT_NOUAKCHOTT_ORIGIN: CityLocation = {
  id: 'nkc_center',
  name: 'نواكشوط — وسط المدينة',
  district: 'نواكشوط',
  lat: 18.0735,
  lng: -15.9582,
};

export const COURIERS: Courier[] = [
  {
    id: 'courier_ahmed',
    name: 'أحمد ولد المنصور',
    vehicleType: 'motorcycle',
    vehicleLabel: 'دراجة نارية سريعة',
    cityArea: 'تفرغ زينة ولكصر',
    avatarUrl: '/src/assets/images/courier_ahmed_1797473604418.jpg',
    completedDeliveries: 1480,
    baseRating: 4.9,
    baseReviews: 124,
    currentLat: 18.086,
    currentLng: -15.975,
    isAvailable: true,
    isPublic: true,
    specialty: 'الطرود السريعة والمستندات المستعجلة في قلب نواكشوط',
  },
  {
    id: 'courier_khaled',
    name: 'خالد ولد السالم',
    vehicleType: 'sedan',
    vehicleLabel: 'سيارة سيدان مكيفة',
    cityArea: 'تيارت ودار النعيم',
    avatarUrl: '/src/assets/images/courier_khaled_1797473604428.jpg',
    completedDeliveries: 1120,
    baseRating: 4.85,
    baseReviews: 98,
    currentLat: 18.104,
    currentLng: -15.932,
    isAvailable: true,
    isPublic: true,
    specialty: 'الطلبات الحساسة والإلكترونيات والهدايا',
  },
  {
    id: 'courier_yousef',
    name: 'يوسف ولد الحسن',
    vehicleType: 'motorcycle',
    vehicleLabel: 'دراجة نارية سريعة',
    cityArea: 'عرفات وتوجونين',
    avatarUrl: '/src/assets/images/courier_yousef_1797473604822.jpg',
    completedDeliveries: 935,
    baseRating: 4.8,
    baseReviews: 76,
    currentLat: 18.046,
    currentLng: -15.948,
    isAvailable: true,
    isPublic: true,
    specialty: 'توصيل الطلبات اليومية والمطاعم والمتاجر',
  },
  {
    id: 'courier_fahad',
    name: 'فهد ولد الداه',
    vehicleType: 'van',
    vehicleLabel: 'فان تجاري مبرد',
    cityArea: 'الميناء والسبخة والرياض',
    avatarUrl: '/src/assets/images/courier_fahad_1797473605300.jpg',
    completedDeliveries: 760,
    baseRating: 4.92,
    baseReviews: 63,
    currentLat: 18.059,
    currentLng: -15.986,
    isAvailable: true,
    isPublic: true,
    specialty: 'الشحنات الكبيرة والتوصيل المبرد للمتاجر والمؤسسات',
  },
];

export const SERVICE_OPTIONS: Array<{
  id: ServiceType;
  label: string;
  description: string;
  baseFee: number;
}> = [
  {
    id: 'express',
    label: 'طرد سريع',
    description: 'توصيل فوري من الباب للباب داخل مقاطعات نواكشوط',
    baseFee: 100,
  },
  {
    id: 'documents',
    label: 'مستندات رسمية',
    description: 'تسليم موثق للمستندات والعقود الحساسة',
    baseFee: 120,
  },
  {
    id: 'errands',
    label: 'طلبات ومتاجر',
    description: 'استلام المشتريات والطلبات من المتاجر والمطاعم',
    baseFee: 90,
  },
  {
    id: 'cold',
    label: 'توصيل مبرد',
    description: 'حفظ درجة الحرارة للحلويات والمنتجات الطبية',
    baseFee: 180,
  },
];

export const VEHICLE_OPTIONS: Array<{
  id: VehicleType;
  label: string;
  capacity: string;
  multiplier: number;
}> = [
  {
    id: 'motorcycle',
    label: 'دراجة نارية',
    capacity: 'حتى ٨ كجم · الأسرع في شوارع نواكشوط',
    multiplier: 1,
  },
  {
    id: 'sedan',
    label: 'سيارة خاصة',
    capacity: 'حتى ٤٠ كجم · حماية كاملة',
    multiplier: 1.35,
  },
  {
    id: 'van',
    label: 'فان تجاري',
    capacity: 'حتى ٣٠٠ كجم · شحنات كبيرة',
    multiplier: 1.9,
  },
];

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; stepIndex: number; badgeClass: string; description: string }
> = {
  pending: {
    label: 'قيد التأكيد',
    stepIndex: 0,
    badgeClass: 'text-amber-800 bg-amber-50 border-amber-200',
    description: 'تم استلام طلبك وتوجيه المندوب إلى نقطة الاستلام في نواكشوط',
  },
  picked_up: {
    label: 'تم الاستلام من المرسل',
    stepIndex: 1,
    badgeClass: 'text-sky-800 bg-sky-50 border-sky-200',
    description: 'الشحنة الآن بحوزة المندوب ويستعد للانطلاق',
  },
  in_transit: {
    label: 'في الطريق إليك',
    stepIndex: 2,
    badgeClass: 'text-teal-800 bg-teal-50 border-teal-200',
    description: 'المندوب يتحرك الآن على المسار المباشر نحو نقطة التسليم',
  },
  delivered: {
    label: 'تم التوصيل بنجاح',
    stepIndex: 3,
    badgeClass: 'text-emerald-800 bg-emerald-50 border-emerald-200',
    description: 'تم تسليم الشحنة للعميل ويمكنك الآن تقييم التجربة والمندوب',
  },
  cancelled: {
    label: 'ملغي',
    stepIndex: -1,
    badgeClass: 'text-slate-700 bg-slate-100 border-slate-200',
    description: 'تم إلغاء الطلب قبل استلام المندوب للشحنة',
  },
};

export const STORE_STATUS_META: Record<
  StoreStatus,
  { label: string; badgeClass: string; textClass: string }
> = {
  pending: {
    label: 'قيد المراجعة',
    badgeClass: 'text-amber-800 bg-amber-50 border-amber-200',
    textClass: 'text-amber-700',
  },
  active: {
    label: 'معتمد ومفعل',
    badgeClass: 'text-emerald-800 bg-emerald-50 border-emerald-200',
    textClass: 'text-emerald-700',
  },
  inactive: {
    label: 'معلق مؤقتاً',
    badgeClass: 'text-slate-700 bg-slate-100 border-slate-200',
    textClass: 'text-slate-500',
  },
};

export const REVIEW_HIGHLIGHT_OPTIONS = [
  'سرعة في الوصول',
  'تعامل راقٍ ومحترم',
  'تغليف وحفظ سليم',
  'التزام تام بالوقت',
  'تواصل واضح ومستمر',
  'دقة في الموقع',
] as const;

export const DEFAULT_PRICING_CONFIG: PricingConfig = {
  id: 'pricing',
  pricePerKm: 20,
  minFare: 100,
  includedKm: 3,
  surgeMultiplier: 1,
  surgeEnabled: false,
  serviceBaseFees: {
    express: 0,
    documents: 30,
    errands: 0,
    cold: 80,
  },
  vehicleMultipliers: {
    motorcycle: 1,
    sedan: 1.35,
    van: 1.9,
  },
  updatedAtMs: 0,
};

export function calculateFareFromDistance(
  roadKm: number,
  serviceType: ServiceType,
  vehicleType: VehicleType,
  pricing?: PricingConfig
): {
  priceSar: number;
  estimatedMinutes: number;
  distanceKm: number;
  surgeApplied: boolean;
  baseFare: number;
  includedKm: number;
  extraKm: number;
  extraDistanceCost: number;
  serviceAddon: number;
  vehicleMultiplier: number;
  surgeMultiplier: number;
} {
  const cfg = pricing ?? DEFAULT_PRICING_CONFIG;
  const baseFare = Math.max(10, Math.round(cfg.minFare));
  const includedKm = Math.max(0, Number.isFinite(cfg.includedKm) ? cfg.includedKm : 0);
  const extraKm = Math.round(Math.max(0, roadKm - includedKm) * 10) / 10;
  const extraDistanceCost = Math.round(extraKm * cfg.pricePerKm);
  const serviceAddon = Math.max(0, Math.round(cfg.serviceBaseFees?.[serviceType] ?? 0));
  const vehicleMult =
    cfg.vehicleMultipliers?.[vehicleType] ??
    VEHICLE_OPTIONS.find((v) => v.id === vehicleType)?.multiplier ??
    1;
  const surgeMult = cfg.surgeEnabled && cfg.surgeMultiplier > 0 ? cfg.surgeMultiplier : 1;

  const rawPrice = (baseFare + extraDistanceCost + serviceAddon) * vehicleMult * surgeMult;
  const rounded = Math.round(rawPrice / 10) * 10;
  const priceSar = Math.max(baseFare, rounded);

  const speedFactor = vehicleType === 'motorcycle' ? 2.5 : vehicleType === 'sedan' ? 3.1 : 3.6;
  const estimatedMinutes = Math.max(12, Math.min(180, Math.round(8 + roadKm * speedFactor)));

  return {
    priceSar,
    estimatedMinutes,
    distanceKm: roadKm,
    surgeApplied: cfg.surgeEnabled && Math.abs(surgeMult - 1) > 0.001,
    baseFare,
    includedKm,
    extraKm,
    extraDistanceCost,
    serviceAddon,
    vehicleMultiplier: vehicleMult,
    surgeMultiplier: surgeMult,
  };
}

export function calculateDeliveryQuote(
  pickup: { lat: number; lng: number },
  dropoff: { lat: number; lng: number },
  serviceType: ServiceType,
  vehicleType: VehicleType,
  pricing?: PricingConfig
): { priceSar: number; estimatedMinutes: number; distanceKm: number } {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(dropoff.lat - pickup.lat);
  const dLng = toRad(dropoff.lng - pickup.lng);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(pickup.lat)) *
      Math.cos(toRad(dropoff.lat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const straightKm = Math.max(1.2, R * c);
  const roadKm = Math.round(straightKm * 1.28 * 10) / 10;

  const res = calculateFareFromDistance(roadKm, serviceType, vehicleType, pricing);
  return {
    priceSar: res.priceSar,
    estimatedMinutes: res.estimatedMinutes,
    distanceKm: res.distanceKm,
  };
}

export function evaluatePromoCode(
  promo: PromoCode,
  subtotalSar: number,
  nowMs: number = Date.now()
): { valid: boolean; discountAmount: number; finalPrice: number; reason?: string } {
  if (!promo.isActive) {
    return {
      valid: false,
      discountAmount: 0,
      finalPrice: subtotalSar,
      reason: 'هذا العرض متوقف حالياً.',
    };
  }
  if (promo.expiresAtMs > 0 && nowMs > promo.expiresAtMs) {
    return {
      valid: false,
      discountAmount: 0,
      finalPrice: subtotalSar,
      reason: 'انتهت صلاحية كود الخصم.',
    };
  }
  if (promo.usageLimit > 0 && promo.usedCount >= promo.usageLimit) {
    return {
      valid: false,
      discountAmount: 0,
      finalPrice: subtotalSar,
      reason: 'تم استنفاد العدد المسموح لاستخدام هذا الكود.',
    };
  }
  if (subtotalSar < promo.minOrderAmount) {
    return {
      valid: false,
      discountAmount: 0,
      finalPrice: subtotalSar,
      reason: `الحد الأدنى للطلب لاستخدام هذا الكود هو ${promo.minOrderAmount} ${CURRENCY_LABEL}.`,
    };
  }

  let discount =
    promo.discountType === 'percent'
      ? Math.round((subtotalSar * promo.discountValue) / 100)
      : Math.round(promo.discountValue);

  if (promo.maxDiscountAmount > 0 && discount > promo.maxDiscountAmount) {
    discount = Math.round(promo.maxDiscountAmount);
  }
  // Keep final order fare strictly positive (>= 10 Ouguiya)
  const maxAllowedDiscount = Math.max(0, subtotalSar - 10);
  discount = Math.max(0, Math.min(discount, maxAllowedDiscount));

  return {
    valid: true,
    discountAmount: discount,
    finalPrice: Math.max(10, subtotalSar - discount),
  };
}
