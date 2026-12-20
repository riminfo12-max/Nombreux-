import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Flame,
  MapPin,
  Package,
  Tag,
  Truck,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  COURIERS,
  CURRENCY_LABEL,
  NOUAKCHOTT_CENTER,
  SERVICE_OPTIONS,
  VEHICLE_OPTIONS,
  calculateDeliveryQuote,
  evaluatePromoCode,
} from '../data/catalog';
import { useNouakchottPlaces } from '../hooks/useNouakchottPlaces';
import type {
  Courier,
  PaymentMethod,
  PricingConfig,
  PromoCode,
  ServiceType,
  VehicleType,
} from '../types';
import { VALIDATION_LIMITS } from '../types';
import { CustomerMapHero } from './CustomerMapHero';
import { NouakchottPickerMap } from './NouakchottPickerMap';
import { NouakchottPlaceInput } from './NouakchottPlaceInput';

export interface CreateOrderInput {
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
  promoCode?: string;
  discountAmount?: number;
}

interface BookingSectionProps {
  user: User | null;
  couriers: Array<Courier & { liveRating: number; liveReviewCount: number }>;
  pricingConfig?: PricingConfig;
  onLookupPromoCode?: (code: string) => Promise<PromoCode | null>;
  onCreateOrder: (input: CreateOrderInput) => Promise<void>;
  onSignIn: () => Promise<void>;
  onJumpToTracking: () => void;
  onOpenCaptain?: () => void;
  isSubmitting: boolean;
}

export function BookingSection({
  user,
  couriers,
  pricingConfig,
  onLookupPromoCode,
  onCreateOrder,
  onSignIn,
  onJumpToTracking,
  onOpenCaptain,
  isSubmitting,
}: BookingSectionProps) {
  const { places: nouakchottPlaces } = useNouakchottPlaces();

  const [serviceType, setServiceType] = useState<ServiceType>('express');
  const [vehicleType, setVehicleType] = useState<VehicleType>('motorcycle');
  const [pickupPoint, setPickupPoint] = useState<{
    name: string;
    lat: number;
    lng: number;
    userSet: boolean;
  }>({
    name: 'موقعي الحالي',
    lat: NOUAKCHOTT_CENTER.lat,
    lng: NOUAKCHOTT_CENTER.lng,
    userSet: false,
  });
  const [dropoffPoint, setDropoffPoint] = useState<{
    name: string;
    lat: number;
    lng: number;
    userSet: boolean;
  }>({
    name: '',
    lat: NOUAKCHOTT_CENTER.lat + 0.018,
    lng: NOUAKCHOTT_CENTER.lng - 0.015,
    userSet: false,
  });
  const [pickupDetail, setPickupDetail] = useState('');
  const [dropoffDetail, setDropoffDetail] = useState('');
  const [showPickupEditor, setShowPickupEditor] = useState(false);
  const [customerName, setCustomerName] = useState(user?.displayName || '');
  const [customerPhone, setCustomerPhone] = useState('22123456');
  const [packageNotes, setPackageNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<PromoCode | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [checkingPromo, setCheckingPromo] = useState(false);
  const [showInlinePickerMap, setShowInlinePickerMap] = useState(false);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [orderCreatedBanner, setOrderCreatedBanner] = useState<string | null>(null);

  // Close details sheet with Escape key
  useEffect(() => {
    if (!isDetailsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsDetailsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isDetailsOpen]);

  // Hydrate fallback coordinates from Nouakchott places without overwriting 'موقعي الحالي' or user selections
  useEffect(() => {
    if (nouakchottPlaces.length >= 2) {
      setPickupPoint((prev) =>
        prev.userSet
          ? prev
          : {
              ...prev,
              lat: nouakchottPlaces[0].lat,
              lng: nouakchottPlaces[0].lng,
            }
      );
    }
  }, [nouakchottPlaces]);

  const baseQuote = useMemo(
    () =>
      calculateDeliveryQuote(
        pickupPoint,
        dropoffPoint,
        serviceType,
        vehicleType,
        pricingConfig
      ),
    [pickupPoint, dropoffPoint, serviceType, vehicleType, pricingConfig]
  );

  const promoEvaluation = useMemo(() => {
    if (!appliedPromo) return null;
    return evaluatePromoCode(appliedPromo, baseQuote.priceSar);
  }, [appliedPromo, baseQuote.priceSar]);

  const quote = useMemo(() => {
    if (promoEvaluation?.valid) {
      return {
        ...baseQuote,
        priceSar: promoEvaluation.finalPrice,
      };
    }
    return baseQuote;
  }, [baseQuote, promoEvaluation]);

  const handleApplyPromo = async () => {
    const cleanCode = promoInput
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '');
    setPromoError(null);
    if (!cleanCode) {
      setPromoError('أدخل كود الخصم أولاً.');
      return;
    }
    if (!VALIDATION_LIMITS.promoCodePattern.test(cleanCode) || cleanCode.length < VALIDATION_LIMITS.promoCodeMin) {
      setPromoError('صيغة كود الخصم غير صالحة.');
      return;
    }
    if (!onLookupPromoCode) {
      setPromoError('التحقق من أكواد الخصم غير متاح حالياً.');
      return;
    }
    setCheckingPromo(true);
    try {
      const found = await onLookupPromoCode(cleanCode);
      if (!found) {
        setAppliedPromo(null);
        setPromoError('كود الخصم غير موجود. تأكد من كتابته بشكل صحيح.');
        return;
      }
      const check = evaluatePromoCode(found, baseQuote.priceSar);
      if (!check.valid) {
        setAppliedPromo(null);
        setPromoError(check.reason ?? 'لا يمكن تطبيق هذا الكود على الطلب الحالي.');
        return;
      }
      setAppliedPromo(found);
      setPromoInput(found.code);
    } catch {
      setPromoError('تعذر التحقق من كود الخصم حالياً.');
    } finally {
      setCheckingPromo(false);
    }
  };

  const assignedCourier = useMemo(() => {
    const activePool = couriers.filter((c) => !c.isSuspended);
    const catalogPool = COURIERS.filter((c) => !c.isSuspended);
    return (
      activePool.find(
        (c) => c.isPublic && c.isAvailable && c.vehicleType === vehicleType
      ) ??
      activePool.find((c) => c.isPublic && c.isAvailable) ??
      activePool.find((c) => c.vehicleType === vehicleType) ??
      activePool[0] ??
      catalogPool[0] ??
      null
    );
  }, [couriers, vehicleType]);

  const handleVehicleSelect = (v: VehicleType) => {
    setVehicleType(v);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setOrderCreatedBanner(null);

    if (!user) {
      await onSignIn();
      return;
    }

    const effectiveName = (customerName.trim() || user.displayName || 'عميل مرسال').slice(
      0,
      VALIDATION_LIMITS.customerNameMax
    );
    const cleanPhone = customerPhone.trim();
    const cleanPickup = (
      pickupDetail.trim()
        ? `${pickupPoint.name} (${pickupDetail.trim()})`
        : pickupPoint.name
    ).slice(0, VALIDATION_LIMITS.addressMax);
    const cleanDropoff = (
      dropoffDetail.trim()
        ? `${dropoffPoint.name} (${dropoffDetail.trim()})`
        : dropoffPoint.name
    ).slice(0, VALIDATION_LIMITS.addressMax);
    const cleanNotes = packageNotes.trim().slice(0, VALIDATION_LIMITS.packageNotesMax);

    if (effectiveName.length < VALIDATION_LIMITS.customerNameMin) {
      setFormError('يرجى إدخال اسم المستلم (حرفان على الأقل).');
      return;
    }
    if (
      cleanPhone.length < VALIDATION_LIMITS.customerPhoneMin ||
      cleanPhone.length > VALIDATION_LIMITS.customerPhoneMax
    ) {
      setFormError('يرجى إدخال رقم هاتف موريتاني صحيح للتواصل عند التسليم.');
      return;
    }
    if (!dropoffPoint.userSet || !dropoffPoint.name.trim()) {
      setFormError('يرجى تحديد الوجهة أولاً قبل تأكيد الطلب.');
      return;
    }
    if (
      Math.abs(pickupPoint.lat - dropoffPoint.lat) < 0.0005 &&
      Math.abs(pickupPoint.lng - dropoffPoint.lng) < 0.0005
    ) {
      setFormError('يرجى تحديد نقطتي استلام وتسليم مختلفتين على خريطة نواكشوط.');
      return;
    }

    try {
      const activePromo =
        appliedPromo && promoEvaluation?.valid ? appliedPromo : null;
      await onCreateOrder({
        customerName: effectiveName,
        customerPhone: cleanPhone,
        serviceType,
        vehicleType,
        pickupAddress: cleanPickup,
        pickupLat: pickupPoint.lat,
        pickupLng: pickupPoint.lng,
        dropoffAddress: cleanDropoff,
        dropoffLat: dropoffPoint.lat,
        dropoffLng: dropoffPoint.lng,
        courierId: assignedCourier?.id ?? 'unassigned',
        courierName: assignedCourier?.name ?? 'بانتظار قبول كابتن',
        packageNotes: cleanNotes,
        paymentMethod,
        priceSar: quote.priceSar,
        estimatedMinutes: quote.estimatedMinutes,
        ...(activePromo && promoEvaluation
          ? {
              promoCode: activePromo.code,
              discountAmount: promoEvaluation.discountAmount,
            }
          : {}),
      });
      setOrderCreatedBanner(
        activePromo
          ? `تم إنشاء الطلب وتطبيق الخصم (${activePromo.code}) بنجاح. يمكنك متابعة خط سير المندوب الآن.`
          : 'تم إنشاء الطلب وتوجيه المندوب في نواكشوط بنجاح. يمكنك متابعة خط سيره الآن.'
      );
      setPackageNotes('');
      setAppliedPromo(null);
      setPromoInput('');
      setPromoError(null);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'تعذر إرسال الطلب، يرجى المحاولة مرة أخرى.'
      );
    }
  };

  return (
    <section id="booking" className="bg-white">
      <CustomerMapHero
        couriers={couriers}
        suggestedPlaces={nouakchottPlaces}
        serviceType={serviceType}
        onSelectServiceType={setServiceType}
        pickupPoint={pickupPoint}
        dropoffPoint={dropoffPoint}
        onChangePickup={setPickupPoint}
        onChangeDropoff={setDropoffPoint}
        quote={quote}
        basePriceSar={baseQuote.priceSar}
        promoInput={promoInput}
        onChangePromoInput={(val) => {
          setPromoInput(val.toUpperCase().replace(/[^A-Z0-9_-]/g, ''));
          if (promoError) setPromoError(null);
        }}
        appliedPromo={appliedPromo}
        promoDiscountAmount={promoEvaluation?.valid ? promoEvaluation.discountAmount : 0}
        promoError={promoError}
        checkingPromo={checkingPromo}
        onApplyPromo={() => void handleApplyPromo()}
        onClearPromo={() => {
          setAppliedPromo(null);
          setPromoInput('');
          setPromoError(null);
        }}
        onRequestDelivery={() => {
          setFormError(null);
          setIsDetailsOpen(true);
        }}
        onJumpToTracking={onJumpToTracking}
        onOpenCaptain={onOpenCaptain}
      />

      {/* Order Details Modal / Bottom Sheet (NOT rendered under the map) */}
      {isDetailsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          dir="rtl"
          role="dialog"
          aria-modal="true"
          aria-label="تفاصيل الطلب"
        >
          <div
            onClick={() => setIsDetailsOpen(false)}
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
          />
          <div
            id="booking-form"
            className="relative z-10 w-full max-w-3xl max-h-[92dvh] sm:max-h-[88dvh] bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
          >
            <div className="px-4 py-4 sm:px-6 sm:py-5 border-b border-slate-200 bg-slate-50/90 flex items-start sm:items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                  تفاصيل الطلب
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                  حدد وجهتك ثم أكمل بيانات المستلم لتأكيد المندوب.
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {dropoffPoint.userSet && (
                  <div className="text-left tabular-nums hidden min-[420px]:block">
                    <span className="text-[11px] text-slate-500 block">السعر التقديري</span>
                    <span className="text-lg sm:text-xl font-bold font-mono text-teal-700">
                      {quote.priceSar} {CURRENCY_LABEL}
                    </span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setIsDetailsOpen(false)}
                  aria-label="إغلاق تفاصيل الطلب"
                  className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <form
              onSubmit={handleSubmit}
              className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-6 sm:space-y-8"
            >
            {/* Step 1: Service & Vehicle Selection */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <div>
                <label className="block text-sm font-semibold text-slate-900 mb-3">
                  ٠١. نوع خدمة التوصيل
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {SERVICE_OPTIONS.map((service) => {
                    const active = serviceType === service.id;
                    return (
                      <button
                        key={service.id}
                        type="button"
                        onClick={() => setServiceType(service.id)}
                        className={`text-right p-4 rounded-lg border transition-colors cursor-pointer ${
                          active
                            ? 'border-teal-700 bg-teal-50/60 text-slate-900'
                            : 'border-slate-200 bg-white hover:border-slate-300 text-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-sm font-semibold">{service.label}</span>
                          <span className="text-xs font-mono text-teal-800 tabular-nums">
                            من {service.baseFee} {CURRENCY_LABEL}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {service.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-900 mb-3">
                  ٠٢. وسيلة التوصيل المناسبة
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {VEHICLE_OPTIONS.map((veh) => {
                    const active = vehicleType === veh.id;
                    return (
                      <button
                        key={veh.id}
                        type="button"
                        onClick={() => handleVehicleSelect(veh.id)}
                        className={`text-right p-3.5 rounded-lg border transition-colors cursor-pointer ${
                          active
                            ? 'border-teal-700 bg-teal-50/60 text-slate-900'
                            : 'border-slate-200 bg-white hover:border-slate-300 text-slate-800'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-sm font-semibold mb-1">
                          <Truck className="w-4 h-4 text-teal-700 shrink-0" />
                          <span>{veh.label}</span>
                        </div>
                        <p className="text-xs text-slate-600 leading-snug">
                          {veh.capacity}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Step 2: Pickup defaults to current location (editable only on demand) + Dropoff */}
            <div className="pt-6 border-t border-slate-200 space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0 text-sm">
                    <span className="w-2.5 h-2.5 rounded-full bg-teal-600 shrink-0" />
                    <span className="text-slate-500 text-xs shrink-0">نقطة الانطلاق:</span>
                    <span className="font-bold text-slate-900 truncate">
                      {pickupPoint.name}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPickupEditor((v) => !v)}
                    className="text-xs font-bold text-teal-700 hover:text-teal-900 underline underline-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {showPickupEditor ? 'إخفاء' : 'تغيير'}
                  </button>
                </div>

                {showPickupEditor && (
                  <div className="space-y-2.5 pt-2 border-t border-slate-200">
                    <NouakchottPlaceInput
                      id="pickup-search"
                      label="اختر نقطة انطلاق أخرى"
                      valueLabel={pickupPoint.name}
                      placeholder="ابحث عن حي أو معلم..."
                      suggestedPlaces={nouakchottPlaces}
                      onSelectLocation={(loc) => {
                        setPickupPoint({ ...loc, userSet: true });
                        setShowPickupEditor(false);
                      }}
                    />
                    <input
                      type="text"
                      value={pickupDetail}
                      onChange={(e) => setPickupDetail(e.target.value)}
                      maxLength={140}
                      placeholder="تفاصيل إضافية لنقطة الاستلام (اختياري)"
                      className="w-full px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700"
                    />
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                <NouakchottPlaceInput
                  id="dropoff-search"
                  label="الوجهة (إلى أين تريد التوصيل؟)"
                  valueLabel={dropoffPoint.name}
                  placeholder="ابحث عن الوجهة (مثلاً: تيارت، عرفات، الميناء...)"
                  suggestedPlaces={nouakchottPlaces}
                  onSelectLocation={(loc) =>
                    setDropoffPoint({ ...loc, userSet: true })
                  }
                />
                {dropoffPoint.userSet && (
                  <input
                    type="text"
                    value={dropoffDetail}
                    onChange={(e) => setDropoffDetail(e.target.value)}
                    maxLength={140}
                    placeholder="تفاصيل إضافية للتسليم (رقم المنزل أو معلم قريب — اختياري)"
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700"
                  />
                )}
              </div>

              <div className="space-y-3">
                <div className="border border-slate-200 rounded-xl bg-slate-50/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-900">
                      تعديل نقاط الاستلام والتسليم على الخريطة
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      يمكنك استخدام الخريطة الرئيسية في الأعلى أو فتح الخريطة المصغرة هنا عند الحاجة.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowInlinePickerMap((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 whitespace-nowrap cursor-pointer transition-colors"
                  >
                    <MapPin className="w-3.5 h-3.5 text-teal-700" />
                    <span>
                      {showInlinePickerMap
                        ? 'إخفاء الخريطة المصغرة'
                        : 'فتح الخريطة المصغرة'}
                    </span>
                  </button>
                </div>

                {showInlinePickerMap && (
                  <NouakchottPickerMap
                    pickup={{ lat: pickupPoint.lat, lng: pickupPoint.lng }}
                    dropoff={{ lat: dropoffPoint.lat, lng: dropoffPoint.lng }}
                    onPickPickup={(pt) =>
                      setPickupPoint({
                        name: `موقع محدد في نواكشوط (${pt.lat.toFixed(4)}, ${pt.lng.toFixed(4)})`,
                        lat: pt.lat,
                        lng: pt.lng,
                        userSet: true,
                      })
                    }
                    onPickDropoff={(pt) =>
                      setDropoffPoint({
                        name: `وجهة محددة في نواكشوط (${pt.lat.toFixed(4)}, ${pt.lng.toFixed(4)})`,
                        lat: pt.lat,
                        lng: pt.lng,
                        userSet: true,
                      })
                    }
                  />
                )}
              </div>
            </div>

            {/* Step 3: Recipient & Payment */}
            <div className="pt-6 border-t border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <label
                  htmlFor="customer-name"
                  className="block text-sm font-semibold text-slate-900 mb-2"
                >
                  اسم المستلم
                </label>
                <input
                  id="customer-name"
                  type="text"
                  required
                  minLength={VALIDATION_LIMITS.customerNameMin}
                  maxLength={VALIDATION_LIMITS.customerNameMax}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="الاسم الكامل للمستلم"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <label
                  htmlFor="customer-phone"
                  className="block text-sm font-semibold text-slate-900 mb-2"
                >
                  رقم هاتف التواصل
                </label>
                <input
                  id="customer-phone"
                  type="tel"
                  required
                  minLength={VALIDATION_LIMITS.customerPhoneMin}
                  maxLength={VALIDATION_LIMITS.customerPhoneMax}
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="22XXXXXX"
                  dir="ltr"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 text-right font-mono tabular-nums focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <span className="block text-sm font-semibold text-slate-900 mb-2">
                  طريقة الدفع
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('cod')}
                    className={`px-3 py-2.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                      paymentMethod === 'cod'
                        ? 'border-teal-700 bg-teal-50/70 text-teal-900'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    الدفع عند الاستلام
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('card')}
                    className={`px-3 py-2.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                      paymentMethod === 'card'
                        ? 'border-teal-700 bg-teal-50/70 text-teal-900'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    بنكيلي / سداد
                  </button>
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="package-notes"
                className="block text-sm font-semibold text-slate-900 mb-2"
              >
                ملاحظات الشحنة (اختياري)
              </label>
              <input
                id="package-notes"
                type="text"
                maxLength={VALIDATION_LIMITS.packageNotesMax}
                value={packageNotes}
                onChange={(e) => setPackageNotes(e.target.value)}
                placeholder="مثال: يرجى الاتصال عند الوصول قرب الكارفور"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-teal-700"
              />
            </div>

            {formError && (
              <div className="p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800">
                {formError}
              </div>
            )}

            {orderCreatedBanner && (
              <div className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 font-medium">
                  <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>{orderCreatedBanner}</span>
                </span>
                <button
                  type="button"
                  onClick={onJumpToTracking}
                  className="font-semibold underline text-emerald-950 whitespace-nowrap cursor-pointer"
                >
                  متابعة المشوار
                </button>
              </div>
            )}

            {/* Price Summary + Promo Code right underneath (shown ONLY after destination is selected) */}
            {dropoffPoint.userSet ? (
              <div className="pt-5 border-t border-slate-200 space-y-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <span className="text-xs text-slate-500 block">
                        السعر التقديري
                      </span>
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-2xl font-bold font-mono text-teal-800 tabular-nums">
                          {quote.priceSar} {CURRENCY_LABEL}
                        </span>
                        {appliedPromo && promoEvaluation?.valid && (
                          <span className="line-through text-slate-400 font-mono text-xs tabular-nums">
                            {baseQuote.priceSar} {CURRENCY_LABEL}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Package className="w-3.5 h-3.5 text-teal-700" />
                        <strong className="font-mono text-slate-900 tabular-nums">
                          {quote.distanceKm} كم
                        </strong>
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <strong className="font-mono text-slate-900 tabular-nums">
                        {quote.estimatedMinutes} دقيقة
                      </strong>
                      {pricingConfig?.surgeEnabled && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[11px] font-semibold">
                          <Flame className="w-3 h-3 text-amber-700" />
                          <span>ذروة ×{pricingConfig.surgeMultiplier}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Promo Code directly under the price */}
                  <div className="pt-3 border-t border-slate-200 space-y-2">
                    <label
                      htmlFor="booking-promo-input"
                      className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
                    >
                      <Tag className="w-3.5 h-3.5 text-teal-700" />
                      <span>كود الخصم (اختياري)</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="booking-promo-input"
                        type="text"
                        maxLength={VALIDATION_LIMITS.promoCodeMax}
                        value={promoInput}
                        disabled={Boolean(appliedPromo)}
                        onChange={(e) => {
                          setPromoInput(
                            e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '')
                          );
                          if (promoError) setPromoError(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !appliedPromo) {
                            e.preventDefault();
                            void handleApplyPromo();
                          }
                        }}
                        placeholder="مثال: WELCOME20"
                        dir="ltr"
                        className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-slate-300 bg-white disabled:bg-slate-100 text-xs font-mono font-bold text-left focus:outline-none focus:border-teal-700"
                      />
                      {appliedPromo ? (
                        <button
                          type="button"
                          onClick={() => {
                            setAppliedPromo(null);
                            setPromoInput('');
                            setPromoError(null);
                          }}
                          className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>إزالة</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={checkingPromo || !promoInput.trim()}
                          onClick={() => void handleApplyPromo()}
                          className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer shrink-0"
                        >
                          {checkingPromo ? 'جاري التحقق...' : 'تطبيق'}
                        </button>
                      )}
                    </div>

                    {promoError && (
                      <p className="text-[11px] text-rose-700 font-medium">
                        {promoError}
                      </p>
                    )}

                    {appliedPromo && promoEvaluation?.valid && (
                      <p className="text-[11px] text-emerald-800 font-semibold flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        <span>
                          تم تطبيق العرض «{appliedPromo.title}» — خصم{' '}
                          <span className="font-mono">
                            {promoEvaluation.discountAmount}
                          </span>{' '}
                          {CURRENCY_LABEL}
                        </span>
                      </p>
                    )}

                    {appliedPromo && promoEvaluation && !promoEvaluation.valid && (
                      <p className="text-[11px] text-amber-800 font-medium">
                        {promoEvaluation.reason}
                      </p>
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full min-h-[48px] px-7 py-3 bg-teal-700 text-white text-sm font-bold rounded-xl hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {isSubmitting
                    ? 'جاري تأكيد الطلب...'
                    : user
                      ? `تأكيد وطلب المندوب (${quote.priceSar} ${CURRENCY_LABEL})`
                      : 'تسجيل الدخول وتأكيد الطلب'}
                </button>
              </div>
            ) : (
              <div className="pt-5 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <p className="text-xs text-slate-500">
                  حدد الوجهة أعلاه ليظهر السعر وخانة كود الخصم وتأكيد الطلب.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    document
                      .getElementById('dropoff-search')
                      ?.focus();
                  }}
                  className="min-h-[44px] px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold rounded-xl whitespace-nowrap cursor-pointer"
                >
                  تحديد الوجهة أولاً
                </button>
              </div>
            )}
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
