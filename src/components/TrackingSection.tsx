import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  MapPin,
  Navigation,
  Package,
  Search,
  Star,
  XCircle,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  COURIERS,
  CURRENCY_LABEL,
  NOUAKCHOTT_CENTER,
  ORDER_STATUS_META,
} from '../data/catalog';
import { useNouakchottPlaces } from '../hooks/useNouakchottPlaces';
import type { DeliveryOrder, OrderStatus } from '../types';
import { LiveDeliveryMap } from './LiveDeliveryMap';

interface TrackingSectionProps {
  user: User | null;
  orders: DeliveryOrder[];
  selectedOrderId: string | null;
  onSelectOrderId: (id: string) => void;
  onAdvanceOrderStatus: (order: DeliveryOrder) => Promise<void>;
  onCancelOrder: (order: DeliveryOrder) => Promise<void>;
  onOpenReviewForOrder: (order: DeliveryOrder) => void;
  onSignIn: () => Promise<void>;
  isLoadingOrders: boolean;
}

const TIMELINE_STEPS: Array<{ status: OrderStatus; title: string }> = [
  { status: 'pending', title: 'تأكيد الطلب' },
  { status: 'picked_up', title: 'استلام الشحنة' },
  { status: 'in_transit', title: 'في الطريق إليك' },
  { status: 'delivered', title: 'تم التسليم' },
];

export function TrackingSection({
  user,
  orders,
  selectedOrderId,
  onSelectOrderId,
  onAdvanceOrderStatus,
  onCancelOrder,
  onOpenReviewForOrder,
  onSignIn,
  isLoadingOrders,
}: TrackingSectionProps) {
  const { places: nouakchottPlaces } = useNouakchottPlaces();
  const [filterTab, setFilterTab] = useState<'all' | 'active' | 'delivered' | 'cancelled'>(
    'all'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [liveMapProgress, setLiveMapProgress] = useState<number | null>(null);
  const [previewMapExpanded, setPreviewMapExpanded] = useState(false);
  const [sectionInView, setSectionInView] = useState(false);
  const sectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setSectionInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setSectionInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: '120px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const previewOrder = useMemo<DeliveryOrder>(() => {
    const p1 = nouakchottPlaces[0];
    const p2 = nouakchottPlaces[1];
    return {
      id: 'preview_live_route',
      trackingCode: 'MRS-NKC-01',
      userId: 'preview',
      customerName: 'معاينة مسار نواكشوط',
      customerPhone: '22000000',
      serviceType: 'express',
      vehicleType: 'motorcycle',
      pickupAddress: p1 ? p1.name : 'نواكشوط — نقطة الانطلاق',
      pickupLat: p1 ? p1.lat : NOUAKCHOTT_CENTER.lat,
      pickupLng: p1 ? p1.lng : NOUAKCHOTT_CENTER.lng,
      dropoffAddress: p2 ? p2.name : 'نواكشوط — نقطة الوصول',
      dropoffLat: p2 ? p2.lat : NOUAKCHOTT_CENTER.lat + 0.018,
      dropoffLng: p2 ? p2.lng : NOUAKCHOTT_CENTER.lng - 0.015,
      courierId: COURIERS[0].id,
      courierName: COURIERS[0].name,
      packageNotes: 'مسار تجريبي حي لاستعراض تتبع المندوب على خريطة نواكشوط',
      paymentMethod: 'cod',
      priceSar: 150,
      estimatedMinutes: 22,
      status: 'in_transit',
      routeProgress: 56,
      hasReview: false,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  }, [nouakchottPlaces]);

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      if (
        filterTab === 'active' &&
        !['pending', 'picked_up', 'in_transit'].includes(order.status)
      ) {
        return false;
      }
      if (filterTab === 'delivered' && order.status !== 'delivered') return false;
      if (filterTab === 'cancelled' && order.status !== 'cancelled') return false;

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          order.trackingCode.toLowerCase().includes(q) ||
          order.courierName.toLowerCase().includes(q) ||
          order.dropoffAddress.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [orders, filterTab, searchQuery]);

  const activeOrder = useMemo(() => {
    if (orders.length === 0) return previewOrder;
    return (
      orders.find((o) => o.id === selectedOrderId) ??
      filteredOrders[0] ??
      orders[0]
    );
  }, [orders, filteredOrders, selectedOrderId, previewOrder]);

  const isPreviewMode = activeOrder.id === previewOrder.id;
  const currentStepIndex = ORDER_STATUS_META[activeOrder.status].stepIndex;

  const handleAdvance = async () => {
    if (isPreviewMode) return;
    setActionBusyId(activeOrder.id);
    try {
      await onAdvanceOrderStatus(activeOrder);
    } finally {
      setActionBusyId(null);
    }
  };

  const handleCancel = async () => {
    if (isPreviewMode) return;
    setActionBusyId(activeOrder.id);
    try {
      await onCancelOrder(activeOrder);
    } finally {
      setActionBusyId(null);
    }
  };

  return (
    <section
      id="tracking"
      ref={sectionRef}
      className="py-12 lg:py-16 border-b border-slate-200 bg-slate-50"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-semibold text-teal-700 mb-1.5">
              خريطة نواكشوط التفاعلية · تحديث لحظي للمسار
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
              التتبع المباشر لخط سير المندوب في نواكشوط
            </h2>
          </div>

          {/* Segmented Filter Tabs */}
          <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg overflow-x-auto w-full sm:w-auto max-w-full">
            {(
              [
                { id: 'all', label: 'الكل' },
                { id: 'active', label: 'نشطة الآن' },
                { id: 'delivered', label: 'تم التوصيل' },
                { id: 'cancelled', label: 'ملغاة' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`px-3 sm:px-3.5 py-2 sm:py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filterTab === tab.id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Orders Sidebar List */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث برقم التتبع أو المندوب..."
                  className="w-full pr-9 pl-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50 text-slate-900 focus:outline-none focus:bg-white focus:border-teal-700"
                />
              </div>
            </div>

            {!user ? (
              <div className="p-6 text-center">
                <Package className="w-8 h-8 text-teal-700 mx-auto mb-2.5" />
                <h3 className="text-sm font-semibold text-slate-900 mb-1">
                  معاينة مسار نواكشوط المباشر
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed mb-4">
                  سجل الدخول بحسابك لحفظ طلباتك ومتابعتها على خريطة نواكشوط لحظة بلحظة.
                </p>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="w-full px-4 py-2.5 bg-teal-700 text-white text-xs font-semibold rounded-lg hover:bg-teal-800 transition-colors cursor-pointer"
                >
                  تسجيل الدخول لعرض طلباتي
                </button>
              </div>
            ) : isLoadingOrders ? (
              <div className="p-6 space-y-3">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-20 rounded-lg bg-slate-100 animate-pulse"
                  />
                ))}
              </div>
            ) : filteredOrders.length === 0 ? (
              <div className="p-6 text-center">
                <MapPin className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-900 mb-1">
                  لا توجد طلبات مطابقة
                </p>
                <p className="text-xs text-slate-600 mb-4">
                  أنشئ طلب توصيل جديد من الأعلى ليظهر هنا مع خريطة التتبع الحية.
                </p>
                <a
                  href="#booking-form"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-800"
                >
                  <span>إنشاء طلب توصيل</span>
                  <ArrowLeft className="w-3.5 h-3.5" />
                </a>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 max-h-[540px] overflow-y-auto">
                {filteredOrders.map((order) => {
                  const selected = activeOrder.id === order.id;
                  const meta = ORDER_STATUS_META[order.status];
                  return (
                    <button
                      key={order.id}
                      type="button"
                      onClick={() => onSelectOrderId(order.id)}
                      className={`w-full text-right p-4 transition-colors cursor-pointer ${
                        selected ? 'bg-teal-50/60' : 'hover:bg-slate-50 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                          {order.trackingCode}
                        </span>
                        <span className="text-xs font-medium text-teal-800">
                          {meta.label}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-slate-900 truncate mb-1">
                        {order.dropoffAddress}
                      </p>
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span>{order.courierName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {order.priceSar} {CURRENCY_LABEL}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Live Map & Order Progress Controls */}
          <div className="lg:col-span-8 space-y-5">
            {isPreviewMode && (
              <div className="px-4 py-3 bg-white border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs text-slate-700">
                <span>
                  <strong className="text-slate-900">معاينة مباشرة لخريطة نواكشوط:</strong>{' '}
                  شاهد حركة المندوب على المسار الفعلي داخل شوارع نواكشوط.
                </span>
                <a
                  href="#booking-form"
                  className="font-semibold text-teal-700 hover:underline whitespace-nowrap"
                >
                  أنشئ طلبك الخاص الآن
                </a>
              </div>
            )}

            {isPreviewMode && !previewMapExpanded ? (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
                <div className="w-12 h-12 rounded-xl bg-teal-50 border border-teal-100 text-teal-700 flex items-center justify-center mx-auto">
                  <Navigation className="w-6 h-6" />
                </div>
                <div className="space-y-1 max-w-md mx-auto">
                  <h3 className="text-base font-bold text-slate-900">
                    معاينة خريطة التتبع المباشر لمندوب نواكشوط
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    عند إنشاء طلب أو اختيار معاينة المسار، ستظهر هنا حركة المندوب ({activeOrder.courierName}) على المسار الفعلي من {activeOrder.pickupAddress} إلى {activeOrder.dropoffAddress}.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setPreviewMapExpanded(true)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer transition-colors"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    <span>تشغيل خريطة المعاينة الحية</span>
                  </button>
                  <a
                    href="#booking-form"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800"
                  >
                    <span>إنشاء طلب فعلي</span>
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            ) : !isPreviewMode && !sectionInView && !selectedOrderId ? (
              <div className="bg-white border border-slate-200 rounded-xl h-[380px] flex flex-col items-center justify-center p-6 text-center text-xs text-slate-500">
                جاري تهيئة خريطة التتبع للطلب {activeOrder.trackingCode}...
              </div>
            ) : (
              <LiveDeliveryMap
                pickup={{ lat: activeOrder.pickupLat, lng: activeOrder.pickupLng }}
                pickupLabel={activeOrder.pickupAddress}
                dropoff={{ lat: activeOrder.dropoffLat, lng: activeOrder.dropoffLng }}
                dropoffLabel={activeOrder.dropoffAddress}
                courierName={activeOrder.courierName}
                vehicleType={activeOrder.vehicleType}
                status={activeOrder.status}
                routeProgress={activeOrder.routeProgress}
                trackingCode={activeOrder.trackingCode}
                onLiveProgressChange={setLiveMapProgress}
              />
            )}

            {/* Status Timeline & Action Bar */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1">
                    <span className="font-mono text-slate-900 font-semibold tabular-nums">
                      {activeOrder.trackingCode}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>المندوب: {activeOrder.courierName}</span>
                    {liveMapProgress !== null &&
                      (activeOrder.status === 'picked_up' ||
                        activeOrder.status === 'in_transit') && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums text-teal-800 font-medium">
                            نسبة المسار {liveMapProgress}٪
                          </span>
                        </>
                      )}
                  </div>
                  <h3 className="text-base font-bold text-slate-900">
                    {ORDER_STATUS_META[activeOrder.status].label}
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {ORDER_STATUS_META[activeOrder.status].description}
                  </p>
                </div>

                {!isPreviewMode && (
                  <div className="flex flex-wrap items-center gap-2.5">
                    {activeOrder.status !== 'delivered' &&
                      activeOrder.status !== 'cancelled' && (
                        <button
                          type="button"
                          disabled={actionBusyId === activeOrder.id}
                          onClick={handleAdvance}
                          className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-700 text-white text-xs font-semibold rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <Navigation className="w-3.5 h-3.5" />
                          <span>
                            {activeOrder.status === 'pending'
                              ? 'تأكيد استلام المندوب للشحنة'
                              : activeOrder.status === 'picked_up'
                                ? 'بدء رحلة التوصيل المباشرة'
                                : 'تأكيد وصول وتسليم الشحنة'}
                          </span>
                        </button>
                      )}

                    {activeOrder.status === 'pending' && (
                      <button
                        type="button"
                        disabled={actionBusyId === activeOrder.id}
                        onClick={handleCancel}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>إلغاء الطلب</span>
                      </button>
                    )}

                    {activeOrder.status === 'delivered' && !activeOrder.hasReview && (
                      <button
                        type="button"
                        onClick={() => onOpenReviewForOrder(activeOrder)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                        <span>تقييم المشوار الآن</span>
                      </button>
                    )}

                    {activeOrder.status === 'delivered' && activeOrder.hasReview && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>تم تقييم هذا المشوار</span>
                      </span>
                    )}
                  </div>
                )}
              </div>

              {!isPreviewMode &&
                activeOrder.status === 'delivered' &&
                !activeOrder.hasReview && (
                  <div className="mb-5 p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-xs font-bold text-amber-950">
                        تم إنهاء المشوار بنجاح — بانتظار تقييمك
                      </p>
                      <p className="text-[11px] text-amber-900">
                        قيّم الكابتن {activeOrder.courierName} وتجربة التوصيل لمساعدتنا في تحسين الخدمة.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenReviewForOrder(activeOrder)}
                      className="px-4 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Star className="w-3.5 h-3.5 fill-white" />
                      <span>إضافة التقييم</span>
                    </button>
                  </div>
                )}

              {/* 4-Stage Stepper */}
              {activeOrder.status !== 'cancelled' && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-100">
                  {TIMELINE_STEPS.map((step, idx) => {
                    const reached = currentStepIndex >= idx;
                    return (
                      <div key={step.status} className="space-y-1.5">
                        <div
                          className={`h-1.5 rounded-full transition-colors ${
                            reached ? 'bg-teal-700' : 'bg-slate-200'
                          }`}
                        />
                        <p
                          className={`text-xs font-medium ${
                            reached ? 'text-slate-900' : 'text-slate-400'
                          }`}
                        >
                          {step.title}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
