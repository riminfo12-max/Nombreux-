import React, { useEffect, useMemo, useState } from 'react';
import {
  BadgePercent,
  Check,
  Copy,
  Flame,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  CURRENCY_LABEL,
  DEFAULT_PRICING_CONFIG,
  SERVICE_OPTIONS,
  VEHICLE_OPTIONS,
  calculateFareFromDistance,
  evaluatePromoCode,
} from '../data/catalog';
import type {
  PricingConfig,
  PromoCode,
  PromoDiscountType,
  ServiceType,
  VehicleType,
} from '../types';
import { VALIDATION_LIMITS } from '../types';

export interface SavePromoCodeInput {
  isEditing: boolean;
  code: string;
  title: string;
  discountType: PromoDiscountType;
  discountValue: number;
  minOrderAmount: number;
  maxDiscountAmount: number;
  isActive: boolean;
  expiresAtMs: number;
  usageLimit: number;
}

interface PricingOffersTabProps {
  pricingConfig: PricingConfig;
  promoCodes: PromoCode[];
  isLoadingPromos: boolean;
  onSavePricing: (next: Omit<PricingConfig, 'updatedAtMs'>) => Promise<void>;
  onSavePromoCode: (input: SavePromoCodeInput) => Promise<void>;
  onTogglePromoActive: (promo: PromoCode, isActive: boolean) => Promise<void>;
  onDeletePromoCode: (code: string) => Promise<void>;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const SURGE_PRESETS = [1.15, 1.25, 1.5, 2.0] as const;

function msToDateInput(ms: number): string {
  if (!ms || ms <= 0) return '';
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function dateInputToEndOfDayMs(value: string): number {
  const trimmed = value.trim();
  if (!trimmed) return 0;
  const parts = trimmed.split('-').map((p) => Number(p));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return 0;
  const [y, m, d] = parts;
  const dt = new Date(y, m - 1, d, 23, 59, 59, 999);
  return Number.isNaN(dt.getTime()) ? 0 : dt.getTime();
}

export function PricingOffersTab({
  pricingConfig,
  promoCodes,
  isLoadingPromos,
  onSavePricing,
  onSavePromoCode,
  onTogglePromoActive,
  onDeletePromoCode,
  onNotify,
}: PricingOffersTabProps) {
  // Pricing draft state
  const [pricePerKm, setPricePerKm] = useState(String(pricingConfig.pricePerKm));
  const [minFare, setMinFare] = useState(String(pricingConfig.minFare));
  const [includedKm, setIncludedKm] = useState(String(pricingConfig.includedKm));
  const [surgeEnabled, setSurgeEnabled] = useState(pricingConfig.surgeEnabled);
  const [surgeMultiplier, setSurgeMultiplier] = useState(
    String(pricingConfig.surgeMultiplier)
  );
  const [serviceBaseFees, setServiceBaseFees] = useState<
    Record<ServiceType, string>
  >({
    express: String(pricingConfig.serviceBaseFees.express),
    documents: String(pricingConfig.serviceBaseFees.documents),
    errands: String(pricingConfig.serviceBaseFees.errands),
    cold: String(pricingConfig.serviceBaseFees.cold),
  });
  const [vehicleMultipliers, setVehicleMultipliers] = useState<
    Record<VehicleType, string>
  >({
    motorcycle: String(pricingConfig.vehicleMultipliers.motorcycle),
    sedan: String(pricingConfig.vehicleMultipliers.sedan),
    van: String(pricingConfig.vehicleMultipliers.van),
  });
  const [savingPricing, setSavingPricing] = useState(false);

  // Live fare simulator
  const [previewService, setPreviewService] = useState<ServiceType>('express');
  const [previewVehicle, setPreviewVehicle] = useState<VehicleType>('motorcycle');
  const [previewKm, setPreviewKm] = useState(6);
  const [previewPromoCode, setPreviewPromoCode] = useState('');

  // Promo form state
  const [showPromoForm, setShowPromoForm] = useState(false);
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [promoTitle, setPromoTitle] = useState('');
  const [promoType, setPromoType] = useState<PromoDiscountType>('percent');
  const [promoValue, setPromoValue] = useState('15');
  const [promoMinOrder, setPromoMinOrder] = useState('150');
  const [promoMaxDiscount, setPromoMaxDiscount] = useState('300');
  const [promoUsageLimit, setPromoUsageLimit] = useState('0');
  const [promoExpiryDate, setPromoExpiryDate] = useState('');
  const [promoIsActive, setPromoIsActive] = useState(true);
  const [savingPromo, setSavingPromo] = useState(false);
  const [busyPromoCode, setBusyPromoCode] = useState<string | null>(null);
  const [confirmDeleteCode, setConfirmDeleteCode] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Sync draft when Firestore config updates
  useEffect(() => {
    setPricePerKm(String(pricingConfig.pricePerKm));
    setMinFare(String(pricingConfig.minFare));
    setIncludedKm(String(pricingConfig.includedKm));
    setSurgeEnabled(pricingConfig.surgeEnabled);
    setSurgeMultiplier(String(pricingConfig.surgeMultiplier));
    setServiceBaseFees({
      express: String(pricingConfig.serviceBaseFees.express),
      documents: String(pricingConfig.serviceBaseFees.documents),
      errands: String(pricingConfig.serviceBaseFees.errands),
      cold: String(pricingConfig.serviceBaseFees.cold),
    });
    setVehicleMultipliers({
      motorcycle: String(pricingConfig.vehicleMultipliers.motorcycle),
      sedan: String(pricingConfig.vehicleMultipliers.sedan),
      van: String(pricingConfig.vehicleMultipliers.van),
    });
  }, [pricingConfig]);

  const draftPricingObject = useMemo<Omit<PricingConfig, 'updatedAtMs'>>(() => {
    const parseNum = (raw: string, fallback: number) => {
      const n = Number(raw);
      return Number.isFinite(n) ? n : fallback;
    };
    return {
      id: 'pricing',
      pricePerKm: parseNum(pricePerKm, pricingConfig.pricePerKm),
      minFare: parseNum(minFare, pricingConfig.minFare),
      includedKm: parseNum(includedKm, pricingConfig.includedKm),
      surgeEnabled,
      surgeMultiplier: parseNum(surgeMultiplier, pricingConfig.surgeMultiplier),
      serviceBaseFees: {
        express: parseNum(serviceBaseFees.express, 0),
        documents: parseNum(serviceBaseFees.documents, 30),
        errands: parseNum(serviceBaseFees.errands, 0),
        cold: parseNum(serviceBaseFees.cold, 80),
      },
      vehicleMultipliers: {
        motorcycle: parseNum(vehicleMultipliers.motorcycle, 1),
        sedan: parseNum(vehicleMultipliers.sedan, 1.35),
        van: parseNum(vehicleMultipliers.van, 1.9),
      },
    };
  }, [
    pricePerKm,
    minFare,
    includedKm,
    surgeEnabled,
    surgeMultiplier,
    serviceBaseFees,
    vehicleMultipliers,
    pricingConfig,
  ]);

  const previewQuote = useMemo(() => {
    const base = calculateFareFromDistance(
      previewKm,
      previewService,
      previewVehicle,
      { ...draftPricingObject, updatedAtMs: 0 }
    );
    const chosenPromo = promoCodes.find((p) => p.code === previewPromoCode);
    const promoEval = chosenPromo
      ? evaluatePromoCode(chosenPromo, base.priceSar)
      : null;
    return { base, promoEval, chosenPromo };
  }, [previewKm, previewService, previewVehicle, draftPricingObject, promoCodes, previewPromoCode]);

  const stats = useMemo(() => {
    const now = Date.now();
    const activeCount = promoCodes.filter(
      (p) =>
        p.isActive &&
        (p.expiresAtMs === 0 || now <= p.expiresAtMs) &&
        (p.usageLimit === 0 || p.usedCount < p.usageLimit)
    ).length;
    const totalUsed = promoCodes.reduce((acc, p) => acc + p.usedCount, 0);
    return { activeCount, totalUsed };
  }, [promoCodes]);

  const handleRestoreDefaults = () => {
    setPricePerKm(String(DEFAULT_PRICING_CONFIG.pricePerKm));
    setMinFare(String(DEFAULT_PRICING_CONFIG.minFare));
    setIncludedKm(String(DEFAULT_PRICING_CONFIG.includedKm));
    setSurgeEnabled(DEFAULT_PRICING_CONFIG.surgeEnabled);
    setSurgeMultiplier(String(DEFAULT_PRICING_CONFIG.surgeMultiplier));
    setServiceBaseFees({
      express: String(DEFAULT_PRICING_CONFIG.serviceBaseFees.express),
      documents: String(DEFAULT_PRICING_CONFIG.serviceBaseFees.documents),
      errands: String(DEFAULT_PRICING_CONFIG.serviceBaseFees.errands),
      cold: String(DEFAULT_PRICING_CONFIG.serviceBaseFees.cold),
    });
    setVehicleMultipliers({
      motorcycle: String(DEFAULT_PRICING_CONFIG.vehicleMultipliers.motorcycle),
      sedan: String(DEFAULT_PRICING_CONFIG.vehicleMultipliers.sedan),
      van: String(DEFAULT_PRICING_CONFIG.vehicleMultipliers.van),
    });
    onNotify('success', 'تمت استعادة القيم الافتراضية في النموذج — اضغط حفظ لتطبيقها.');
  };

  const handleSavePricingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next = draftPricingObject;

    if (next.pricePerKm < 1 || next.pricePerKm > VALIDATION_LIMITS.pricingMaxPerKm) {
      onNotify('error', `سعر الكيلومتر يجب أن يكون بين 1 و${VALIDATION_LIMITS.pricingMaxPerKm} ${CURRENCY_LABEL}.`);
      return;
    }
    if (next.minFare < VALIDATION_LIMITS.pricingMinFareBound || next.minFare > 100000) {
      onNotify('error', 'سعر البداية يجب أن يكون بين 10 و100000 أوقية.');
      return;
    }
    if (next.includedKm < 0 || next.includedKm > VALIDATION_LIMITS.pricingMaxIncludedKm) {
      onNotify('error', `عدد الكيلومترات المشمولة يجب أن يكون بين 0 و${VALIDATION_LIMITS.pricingMaxIncludedKm} كم.`);
      return;
    }
    if (
      next.surgeMultiplier < VALIDATION_LIMITS.pricingMinSurge ||
      next.surgeMultiplier > VALIDATION_LIMITS.pricingMaxSurge
    ) {
      onNotify('error', 'معامل أوقات الذروة يجب أن يكون بين 0.5 و3.');
      return;
    }
    for (const s of SERVICE_OPTIONS) {
      const fee = next.serviceBaseFees[s.id];
      if (fee < 0 || fee > VALIDATION_LIMITS.pricingMaxBaseFee) {
        onNotify('error', `الرسوم الأساسية لخدمة "${s.label}" يجب أن تكون بين 0 و2000 أوقية.`);
        return;
      }
    }
    for (const v of VEHICLE_OPTIONS) {
      const mult = next.vehicleMultipliers[v.id];
      if (
        mult < VALIDATION_LIMITS.pricingMinVehicleMult ||
        mult > VALIDATION_LIMITS.pricingMaxVehicleMult
      ) {
        onNotify('error', `معامل المركبة "${v.label}" يجب أن يكون بين 0.5 و5.`);
        return;
      }
    }

    setSavingPricing(true);
    try {
      await onSavePricing({
        ...next,
        pricePerKm: Math.round(next.pricePerKm * 10) / 10,
        minFare: Math.round(next.minFare),
        includedKm: Math.round(next.includedKm * 10) / 10,
        surgeMultiplier: Math.round(next.surgeMultiplier * 100) / 100,
        serviceBaseFees: {
          express: Math.round(next.serviceBaseFees.express),
          documents: Math.round(next.serviceBaseFees.documents),
          errands: Math.round(next.serviceBaseFees.errands),
          cold: Math.round(next.serviceBaseFees.cold),
        },
        vehicleMultipliers: {
          motorcycle: Math.round(next.vehicleMultipliers.motorcycle * 100) / 100,
          sedan: Math.round(next.vehicleMultipliers.sedan * 100) / 100,
          van: Math.round(next.vehicleMultipliers.van * 100) / 100,
        },
      });
      onNotify('success', 'تم حفظ إعدادات التسعير وتطبيقها فوراً على الطلبات الجديدة.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'تعذر حفظ إعدادات التسعير.');
    } finally {
      setSavingPricing(false);
    }
  };

  const resetPromoForm = () => {
    setEditingCode(null);
    setPromoCodeInput('');
    setPromoTitle('');
    setPromoType('percent');
    setPromoValue('15');
    setPromoMinOrder('150');
    setPromoMaxDiscount('300');
    setPromoUsageLimit('0');
    setPromoExpiryDate('');
    setPromoIsActive(true);
  };

  const openEditPromo = (promo: PromoCode) => {
    setEditingCode(promo.code);
    setPromoCodeInput(promo.code);
    setPromoTitle(promo.title);
    setPromoType(promo.discountType);
    setPromoValue(String(promo.discountValue));
    setPromoMinOrder(String(promo.minOrderAmount));
    setPromoMaxDiscount(String(promo.maxDiscountAmount));
    setPromoUsageLimit(String(promo.usageLimit));
    setPromoExpiryDate(msToDateInput(promo.expiresAtMs));
    setPromoIsActive(promo.isActive);
    setShowPromoForm(true);
  };

  const handleSavePromoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = promoCodeInput.trim().toUpperCase();
    const cleanTitle = promoTitle.trim();
    const numValue = Number(promoValue);
    const numMinOrder = Math.max(0, Math.round(Number(promoMinOrder) || 0));
    const numMaxDiscount =
      promoType === 'percent' ? Math.max(0, Math.round(Number(promoMaxDiscount) || 0)) : 0;
    const numUsageLimit = Math.max(0, Math.round(Number(promoUsageLimit) || 0));
    const expiresAtMs = dateInputToEndOfDayMs(promoExpiryDate);

    if (
      cleanCode.length < VALIDATION_LIMITS.promoCodeMin ||
      cleanCode.length > VALIDATION_LIMITS.promoCodeMax ||
      !VALIDATION_LIMITS.promoCodePattern.test(cleanCode)
    ) {
      onNotify('error', 'كود الخصم يجب أن يتكون من 3 إلى 24 حرفاً إنجليزياً كبيراً أو أرقام (بدون مسافات).');
      return;
    }
    if (cleanTitle.length < VALIDATION_LIMITS.promoTitleMin) {
      onNotify('error', 'يرجى إدخال عنوان واضح للعرض.');
      return;
    }
    if (promoType === 'percent' && (!Number.isFinite(numValue) || numValue < 1 || numValue > VALIDATION_LIMITS.promoMaxPercent)) {
      onNotify('error', `نسبة الخصم يجب أن تكون بين 1% و${VALIDATION_LIMITS.promoMaxPercent}%.`);
      return;
    }
    if (promoType === 'fixed' && (!Number.isFinite(numValue) || numValue < 1 || numValue > VALIDATION_LIMITS.promoMaxFixed)) {
      onNotify('error', `قيمة الخصم الثابت يجب أن تكون بين 1 و${VALIDATION_LIMITS.promoMaxFixed} ${CURRENCY_LABEL}.`);
      return;
    }
    if (numMinOrder > VALIDATION_LIMITS.pricingMaxFareBound) {
      onNotify('error', 'الحد الأدنى للطلب غير صالح.');
      return;
    }
    if (numUsageLimit > VALIDATION_LIMITS.promoMaxUsageLimit) {
      onNotify('error', 'حد الاستخدام الأقصى مرتفع جداً.');
      return;
    }
    if (!editingCode && promoCodes.some((p) => p.code === cleanCode)) {
      onNotify('error', `الكود ${cleanCode} موجود مسبقاً. اختر كوداً آخر أو عدّل الكود الحالي.`);
      return;
    }

    setSavingPromo(true);
    try {
      await onSavePromoCode({
        isEditing: Boolean(editingCode),
        code: cleanCode,
        title: cleanTitle.slice(0, VALIDATION_LIMITS.promoTitleMax),
        discountType: promoType,
        discountValue: Math.round(numValue),
        minOrderAmount: numMinOrder,
        maxDiscountAmount: numMaxDiscount,
        isActive: promoIsActive,
        expiresAtMs,
        usageLimit: numUsageLimit,
      });
      onNotify(
        'success',
        editingCode
          ? `تم تحديث كود الخصم ${cleanCode} بنجاح.`
          : `تم إنشاء كود الخصم ${cleanCode} وتجهيزه للعملاء.`
      );
      setShowPromoForm(false);
      resetPromoForm();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'تعذر حفظ كود الخصم.');
    } finally {
      setSavingPromo(false);
    }
  };

  const handleToggleActive = async (promo: PromoCode) => {
    setBusyPromoCode(promo.code);
    try {
      await onTogglePromoActive(promo, !promo.isActive);
      onNotify(
        'success',
        !promo.isActive
          ? `تم تفعيل العرض ${promo.code}.`
          : `تم إيقاف العرض ${promo.code} مؤقتاً.`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'تعذر تحديث حالة العرض.');
    } finally {
      setBusyPromoCode(null);
    }
  };

  const handleDeletePromo = async (code: string) => {
    setBusyPromoCode(code);
    try {
      await onDeletePromoCode(code);
      setConfirmDeleteCode(null);
      if (previewPromoCode === code) setPreviewPromoCode('');
      onNotify('success', `تم حذف كود الخصم ${code}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'تعذر حذف كود الخصم.');
    } finally {
      setBusyPromoCode(null);
    }
  };

  const handleCopyCode = (code: string) => {
    try {
      void navigator.clipboard?.writeText(code);
    } catch {
      // Ignore clipboard unavailability
    }
    setCopiedCode(code);
    window.setTimeout(() => setCopiedCode(null), 1600);
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">كل كم إضافي بعد البداية</p>
          <p className="text-2xl font-bold font-mono text-slate-900 tabular-nums">
            {pricingConfig.pricePerKm}{' '}
            <span className="text-xs font-sans font-semibold text-slate-500">
              {CURRENCY_LABEL}/كم
            </span>
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">سعر البداية المشمول</p>
          <p className="text-2xl font-bold font-mono text-teal-800 tabular-nums">
            {pricingConfig.minFare}{' '}
            <span className="text-xs font-sans font-semibold text-slate-500">
              {CURRENCY_LABEL} · لأول {pricingConfig.includedKm} كم
            </span>
          </p>
        </div>

        <div
          className={`border rounded-xl p-4 space-y-1 ${
            pricingConfig.surgeEnabled
              ? 'bg-amber-50 border-amber-300'
              : 'bg-white border-slate-200'
          }`}
        >
          <p className="text-xs font-medium text-slate-600 flex items-center gap-1.5">
            <Flame
              className={`w-3.5 h-3.5 ${
                pricingConfig.surgeEnabled ? 'text-amber-600' : 'text-slate-400'
              }`}
            />
            <span>تسعيرة أوقات الذروة</span>
          </p>
          <p
            className={`text-2xl font-bold font-mono tabular-nums ${
              pricingConfig.surgeEnabled ? 'text-amber-900' : 'text-slate-900'
            }`}
          >
            {pricingConfig.surgeEnabled
              ? `×${pricingConfig.surgeMultiplier}`
              : 'عادية'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">العروض وأكواد الخصم</p>
          <p className="text-2xl font-bold font-mono text-slate-900 tabular-nums">
            {stats.activeCount}{' '}
            <span className="text-xs font-sans font-semibold text-slate-500">
              نشط · {stats.totalUsed} استخدام
            </span>
          </p>
        </div>
      </div>

      {/* Section 1: Pricing Configuration */}
      <form
        onSubmit={handleSavePricingSubmit}
        className="bg-white border border-slate-200 rounded-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <BadgePercent className="w-4 h-4 text-teal-700" />
              <span>إعدادات التسعير الأساسي وأوقات الذروة</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              أي تعديل هنا يُطبّق فوراً على حساب أسعار الطلبات الجديدة للعملاء والإدارة.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRestoreDefaults}
              className="px-3 py-2 text-xs font-semibold text-slate-700 border border-slate-300 bg-white hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>الافتراضي</span>
            </button>
            <button
              type="submit"
              disabled={savingPricing}
              className="px-4 py-2 text-xs font-bold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingPricing ? 'جاري الحفظ...' : 'حفظ إعدادات التسعير'}</span>
            </button>
          </div>
        </div>

        <div className="p-5 grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {/* Tiered Start Fare + Included Km + Extra Per-Km Rate */}
            <div className="p-4 rounded-xl border border-teal-200 bg-teal-50/40 space-y-3">
              <div>
                <h3 className="text-xs font-bold text-teal-950">
                  قاعدة احتساب المسافة (بداية ثابتة ثم لكل كيلومتر إضافي)
                </h3>
                <p className="text-[11px] text-teal-900 mt-0.5 tabular-nums">
                  مثال وفق قيمك الحالية: يبدأ المشوار بـ{' '}
                  <strong className="font-mono">{draftPricingObject.minFare}</strong>{' '}
                  {CURRENCY_LABEL} صالحة لأول{' '}
                  <strong className="font-mono">{draftPricingObject.includedKm}</strong>{' '}
                  كم، وبعدها يُضاف{' '}
                  <strong className="font-mono">{draftPricingObject.pricePerKm}</strong>{' '}
                  {CURRENCY_LABEL} عن كل كم إضافي (بلا حد أقصى).
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="pricing-min-fare"
                    className="block text-xs font-semibold text-slate-800 mb-1.5"
                  >
                    سعر البداية ({CURRENCY_LABEL})
                  </label>
                  <input
                    id="pricing-min-fare"
                    type="number"
                    step="10"
                    min={VALIDATION_LIMITS.pricingMinFareBound}
                    max={100000}
                    value={minFare}
                    onChange={(e) => setMinFare(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono tabular-nums focus:outline-none focus:border-teal-700"
                  />
                </div>

                <div>
                  <label
                    htmlFor="pricing-included-km"
                    className="block text-xs font-semibold text-slate-800 mb-1.5"
                  >
                    صالح لعدد الكيلومترات (كم)
                  </label>
                  <input
                    id="pricing-included-km"
                    type="number"
                    step="0.5"
                    min={0}
                    max={VALIDATION_LIMITS.pricingMaxIncludedKm}
                    value={includedKm}
                    onChange={(e) => setIncludedKm(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono tabular-nums focus:outline-none focus:border-teal-700"
                  />
                </div>

                <div>
                  <label
                    htmlFor="pricing-per-km"
                    className="block text-xs font-semibold text-slate-800 mb-1.5"
                  >
                    سعر كل كم إضافي ({CURRENCY_LABEL}/كم)
                  </label>
                  <input
                    id="pricing-per-km"
                    type="number"
                    step="0.5"
                    min={1}
                    max={VALIDATION_LIMITS.pricingMaxPerKm}
                    value={pricePerKm}
                    onChange={(e) => setPricePerKm(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono tabular-nums focus:outline-none focus:border-teal-700"
                  />
                </div>
              </div>
            </div>

            {/* Peak / Surge Controls */}
            <div
              className={`rounded-xl border p-4 space-y-3 ${
                surgeEnabled
                  ? 'bg-amber-50/70 border-amber-300'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <Flame
                      className={`w-4 h-4 ${
                        surgeEnabled ? 'text-amber-600' : 'text-slate-400'
                      }`}
                    />
                    <span>مضاعفة تسعيرة أوقات الذروة</span>
                  </p>
                  <p className="text-xs text-slate-600">
                    تُستخدم أثناء الزحام أو الأمطار أو أوقات الطلب المرتفع لرفع السعر تلقائياً.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSurgeEnabled((prev) => !prev)}
                  className={`px-4 py-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    surgeEnabled
                      ? 'bg-amber-600 border-amber-600 text-white hover:bg-amber-700'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {surgeEnabled ? 'الذروة مفعّلة' : 'تفعيل تسعيرة الذروة'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {SURGE_PRESETS.map((preset) => {
                  const selected = Math.abs(Number(surgeMultiplier) - preset) < 0.001;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setSurgeMultiplier(String(preset));
                        setSurgeEnabled(true);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold border cursor-pointer ${
                        selected && surgeEnabled
                          ? 'bg-amber-700 text-white border-amber-700'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      ×{preset}
                    </button>
                  );
                })}
                <div className="flex items-center gap-1.5 mr-auto">
                  <label
                    htmlFor="surge-custom"
                    className="text-xs font-medium text-slate-600"
                  >
                    مضاعف مخصص:
                  </label>
                  <input
                    id="surge-custom"
                    type="number"
                    step="0.05"
                    min={VALIDATION_LIMITS.pricingMinSurge}
                    max={VALIDATION_LIMITS.pricingMaxSurge}
                    value={surgeMultiplier}
                    onChange={(e) => setSurgeMultiplier(e.target.value)}
                    className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono tabular-nums focus:outline-none focus:border-teal-700"
                  />
                </div>
              </div>
            </div>

            {/* Service Optional Add-ons */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold text-slate-800">
                رسوم إضافية اختيارية حسب نوع الخدمة ({CURRENCY_LABEL}) — ضع 0 إذا لا يوجد
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {SERVICE_OPTIONS.map((service) => (
                  <div
                    key={service.id}
                    className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5"
                  >
                    <label
                      htmlFor={`svc-fee-${service.id}`}
                      className="block text-xs font-semibold text-slate-900"
                    >
                      {service.label}
                    </label>
                    <input
                      id={`svc-fee-${service.id}`}
                      type="number"
                      step="10"
                      min={0}
                      max={VALIDATION_LIMITS.pricingMaxBaseFee}
                      value={serviceBaseFees[service.id]}
                      onChange={(e) =>
                        setServiceBaseFees((prev) => ({
                          ...prev,
                          [service.id]: e.target.value,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-sm font-mono tabular-nums focus:outline-none focus:border-teal-700"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Vehicle Multipliers */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold text-slate-800">
                معامل السعر حسب نوع المركبة
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {VEHICLE_OPTIONS.map((vehicle) => (
                  <div
                    key={vehicle.id}
                    className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5"
                  >
                    <label
                      htmlFor={`veh-mult-${vehicle.id}`}
                      className="block text-xs font-semibold text-slate-900"
                    >
                      {vehicle.label}
                    </label>
                    <input
                      id={`veh-mult-${vehicle.id}`}
                      type="number"
                      step="0.05"
                      min={VALIDATION_LIMITS.pricingMinVehicleMult}
                      max={VALIDATION_LIMITS.pricingMaxVehicleMult}
                      value={vehicleMultipliers[vehicle.id]}
                      onChange={(e) =>
                        setVehicleMultipliers((prev) => ({
                          ...prev,
                          [vehicle.id]: e.target.value,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-sm font-mono tabular-nums focus:outline-none focus:border-teal-700"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Live Fare Simulator */}
          <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-4 space-y-4 h-fit">
            <div>
              <h3 className="text-sm font-bold text-teal-950">معاينة فورية للسعر</h3>
              <p className="text-[11px] text-teal-800 mt-0.5">
                جرّب القيم المعدّلة قبل الحفظ لمتابعة السعر النهائي الذي سيظهر للعميل.
              </p>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  نوع الخدمة
                </label>
                <select
                  value={previewService}
                  onChange={(e) => setPreviewService(e.target.value as ServiceType)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:border-teal-700"
                >
                  {SERVICE_OPTIONS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  المركبة
                </label>
                <select
                  value={previewVehicle}
                  onChange={(e) => setPreviewVehicle(e.target.value as VehicleType)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:border-teal-700"
                >
                  {VEHICLE_OPTIONS.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-800">المسافة</label>
                  <span className="font-mono font-bold text-teal-900 tabular-nums">
                    {previewKm} كم
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={30}
                  step={1}
                  value={previewKm}
                  onChange={(e) => setPreviewKm(Number(e.target.value))}
                  className="w-full accent-teal-700 cursor-pointer"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  تجربة كود خصم (اختياري)
                </label>
                <select
                  value={previewPromoCode}
                  onChange={(e) => setPreviewPromoCode(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:border-teal-700"
                >
                  <option value="">بدون خصم</option>
                  {promoCodes.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.code} — {p.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="bg-white border border-teal-200 rounded-xl p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between text-slate-600">
                <span>
                  سعر البداية (أول {previewQuote.base.includedKm} كم)
                </span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {previewQuote.base.baseFare} {CURRENCY_LABEL}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>
                  مسافة إضافية ({previewQuote.base.extraKm} كم × {draftPricingObject.pricePerKm})
                </span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  +{previewQuote.base.extraDistanceCost} {CURRENCY_LABEL}
                </span>
              </div>
              {previewQuote.base.serviceAddon > 0 && (
                <div className="flex items-center justify-between text-slate-600">
                  <span>إضافة نوع الخدمة</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    +{previewQuote.base.serviceAddon} {CURRENCY_LABEL}
                  </span>
                </div>
              )}
              {Math.abs(previewQuote.base.vehicleMultiplier - 1) > 0.001 && (
                <div className="flex items-center justify-between text-slate-600">
                  <span>معامل المركبة</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    ×{previewQuote.base.vehicleMultiplier}
                  </span>
                </div>
              )}
              {previewQuote.base.surgeApplied && (
                <div className="flex items-center justify-between text-amber-800">
                  <span>يشمل ذروة</span>
                  <span className="font-mono font-bold tabular-nums">
                    ×{draftPricingObject.surgeMultiplier}
                  </span>
                </div>
              )}
              {previewQuote.promoEval && previewQuote.promoEval.valid && (
                <div className="flex items-center justify-between text-emerald-700">
                  <span>خصم ({previewQuote.chosenPromo?.code})</span>
                  <span className="font-mono font-bold tabular-nums">
                    -{previewQuote.promoEval.discountAmount} {CURRENCY_LABEL}
                  </span>
                </div>
              )}
              {previewQuote.promoEval && !previewQuote.promoEval.valid && (
                <p className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1.5">
                  {previewQuote.promoEval.reason}
                </p>
              )}
              <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                <span className="font-bold text-slate-900">السعر النهائي للعميل</span>
                <span className="text-lg font-mono font-bold text-teal-800 tabular-nums">
                  {previewQuote.promoEval?.valid
                    ? previewQuote.promoEval.finalPrice
                    : previewQuote.base.priceSar}{' '}
                  {CURRENCY_LABEL}
                </span>
              </div>
            </div>
          </div>
        </div>
      </form>

      {/* Section 2: Promo Codes & Offers Manager */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Tag className="w-4 h-4 text-teal-700" />
              <span>أكواد الخصم والعروض الترويجية</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              أنشئ أكواد خصم بنسبة مئوية أو مبلغ ثابت مع شروط الاستخدام وتاريخ الانتهاء.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (showPromoForm && !editingCode) {
                setShowPromoForm(false);
              } else {
                resetPromoForm();
                setShowPromoForm(true);
              }
            }}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            {showPromoForm && !editingCode ? (
              <>
                <X className="w-3.5 h-3.5" />
                <span>إغلاق النموذج</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة كود خصم جديد</span>
              </>
            )}
          </button>
        </div>

        {showPromoForm && (
          <form
            onSubmit={handleSavePromoSubmit}
            className="p-5 border-b border-slate-200 bg-slate-50/70 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editingCode
                  ? `تعديل كود الخصم: ${editingCode}`
                  : 'إنشاء كود خصم جديد'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowPromoForm(false);
                  resetPromoForm();
                }}
                className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                إلغاء
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  رمز الكود (إنجليزي)
                </label>
                <input
                  type="text"
                  disabled={Boolean(editingCode)}
                  maxLength={VALIDATION_LIMITS.promoCodeMax}
                  value={promoCodeInput}
                  onChange={(e) =>
                    setPromoCodeInput(
                      e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '')
                    )
                  }
                  placeholder="WELCOME20"
                  dir="ltr"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white disabled:bg-slate-100 text-xs font-mono font-bold text-left focus:outline-none focus:border-teal-700"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  اسم العرض أو الحملة
                </label>
                <input
                  type="text"
                  maxLength={VALIDATION_LIMITS.promoTitleMax}
                  value={promoTitle}
                  onChange={(e) => setPromoTitle(e.target.value)}
                  placeholder="مثال: خصم 15% على أول توصيل في نواكشوط"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  نوع الخصم
                </label>
                <select
                  value={promoType}
                  onChange={(e) => setPromoType(e.target.value as PromoDiscountType)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:border-teal-700"
                >
                  <option value="percent">نسبة مئوية (%)</option>
                  <option value="fixed">مبلغ ثابت ({CURRENCY_LABEL})</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  {promoType === 'percent'
                    ? 'النسبة المئوية (1–90%)'
                    : `قيمة الخصم (${CURRENCY_LABEL})`}
                </label>
                <input
                  type="number"
                  min={1}
                  max={
                    promoType === 'percent'
                      ? VALIDATION_LIMITS.promoMaxPercent
                      : VALIDATION_LIMITS.promoMaxFixed
                  }
                  value={promoValue}
                  onChange={(e) => setPromoValue(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono tabular-nums focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  الحد الأدنى للطلب ({CURRENCY_LABEL})
                </label>
                <input
                  type="number"
                  min={0}
                  max={VALIDATION_LIMITS.pricingMaxFareBound}
                  value={promoMinOrder}
                  onChange={(e) => setPromoMinOrder(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono tabular-nums focus:outline-none focus:border-teal-700"
                />
              </div>

              {promoType === 'percent' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">
                    سقف الخصم (0 = بلا سقف)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={VALIDATION_LIMITS.pricingMaxFareBound}
                    value={promoMaxDiscount}
                    onChange={(e) => setPromoMaxDiscount(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono tabular-nums focus:outline-none focus:border-teal-700"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  حد الاستخدام (0 = مفتوح)
                </label>
                <input
                  type="number"
                  min={0}
                  max={VALIDATION_LIMITS.promoMaxUsageLimit}
                  value={promoUsageLimit}
                  onChange={(e) => setPromoUsageLimit(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono tabular-nums focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  تاريخ الانتهاء (اختياري)
                </label>
                <input
                  type="date"
                  value={promoExpiryDate}
                  onChange={(e) => setPromoExpiryDate(e.target.value)}
                  dir="ltr"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:border-teal-700"
                />
              </div>

              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={promoIsActive}
                    onChange={(e) => setPromoIsActive(e.target.checked)}
                    className="w-4 h-4 accent-teal-700 rounded"
                  />
                  <span>مفعّل وفوري للعملاء</span>
                </label>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="submit"
                disabled={savingPromo}
                className="px-5 py-2 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-bold rounded-lg cursor-pointer"
              >
                {savingPromo
                  ? 'جاري الحفظ...'
                  : editingCode
                    ? 'حفظ التعديلات'
                    : 'إنشاء وتفعيل الكود'}
              </button>
            </div>
          </form>
        )}

        <div className="p-5">
          {isLoadingPromos ? (
            <div className="space-y-3">
              {[1, 2].map((i) => (
                <div key={i} className="h-16 rounded-xl bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : promoCodes.length === 0 ? (
            <div className="py-10 text-center space-y-2 border border-dashed border-slate-300 rounded-xl bg-slate-50/50">
              <Tag className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-800">
                لا توجد أكواد خصم مضافة بعد
              </p>
              <p className="text-xs text-slate-500">
                أضف أول كود خصم ترويجي ليتمكن العملاء من إدخاله عند طلب التوصيل.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {promoCodes.map((promo) => {
                const now = Date.now();
                const isExpired = promo.expiresAtMs > 0 && now > promo.expiresAtMs;
                const isExhausted =
                  promo.usageLimit > 0 && promo.usedCount >= promo.usageLimit;
                const statusLabel = !promo.isActive
                  ? 'متوقف'
                  : isExpired
                    ? 'منتهي الصلاحية'
                    : isExhausted
                      ? 'مستنفد'
                      : 'نشط';
                const statusClass = !promo.isActive
                  ? 'bg-slate-100 text-slate-700 border-slate-200'
                  : isExpired || isExhausted
                    ? 'bg-rose-50 text-rose-800 border-rose-200'
                    : 'bg-emerald-50 text-emerald-800 border-emerald-200';
                const isBusy = busyPromoCode === promo.code;

                return (
                  <div
                    key={promo.code}
                    className="p-4 rounded-xl border border-slate-200 bg-white flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          dir="ltr"
                          className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-mono text-xs font-bold tracking-wider"
                        >
                          {promo.code}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyCode(promo.code)}
                          title="نسخ الكود"
                          className="p-1 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                        >
                          {copiedCode === promo.code ? (
                            <Check className="w-3.5 h-3.5 text-emerald-700" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <span
                          className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${statusClass}`}
                        >
                          {statusLabel}
                        </span>
                        <span className="px-2 py-0.5 text-[11px] font-bold rounded bg-teal-50 text-teal-800 border border-teal-200">
                          {promo.discountType === 'percent'
                            ? `خصم ${promo.discountValue}%${
                                promo.maxDiscountAmount > 0
                                  ? ` (حتى ${promo.maxDiscountAmount} ${CURRENCY_LABEL})`
                                  : ''
                              }`
                            : `خصم ${promo.discountValue} ${CURRENCY_LABEL}`}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-slate-900">{promo.title}</p>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 tabular-nums">
                        <span>
                          الاستخدام:{' '}
                          <strong className="text-slate-800 font-mono">
                            {promo.usedCount}
                            {promo.usageLimit > 0 ? ` / ${promo.usageLimit}` : ' (مفتوح)'}
                          </strong>
                        </span>
                        {promo.minOrderAmount > 0 && (
                          <span>
                            الحد الأدنى: {promo.minOrderAmount} {CURRENCY_LABEL}
                          </span>
                        )}
                        <span>
                          الانتهاء:{' '}
                          {promo.expiresAtMs > 0
                            ? msToDateInput(promo.expiresAtMs)
                            : 'بلا انتهاء'}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleToggleActive(promo)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer disabled:opacity-60 ${
                          promo.isActive
                            ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                            : 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                        }`}
                      >
                        {promo.isActive ? 'إيقاف' : 'تفعيل'}
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openEditPromo(promo)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>تعديل</span>
                      </button>

                      {confirmDeleteCode === promo.code ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDeletePromo(promo.code)}
                            className="px-2.5 py-1.5 bg-red-600 text-white text-xs font-semibold rounded-lg hover:bg-red-700 cursor-pointer"
                          >
                            تأكيد الحذف
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCode(null)}
                            className="px-2 py-1.5 text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                          >
                            إلغاء
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteCode(promo.code)}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-red-200 text-red-700 hover:bg-red-50 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>حذف</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
