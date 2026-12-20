import React, { useEffect, useMemo, useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import { AlertCircle, Car } from 'lucide-react';
import {
  CURRENCY_LABEL,
  NOUAKCHOTT_CENTER,
  ORDER_STATUS_META,
} from '../data/catalog';
import type { Courier, DeliveryOrder } from '../types';
import { useMapsQuotaExceeded } from '../utils/mapsQuota';
import type { PotentialTripCandidate } from '../utils/potentialTrips';

interface AdminOperationsMapProps {
  orders: DeliveryOrder[];
  couriers: Array<Courier & { liveRating: number; liveReviewCount: number }>;
  potentialTrips?: PotentialTripCandidate[];
  selectedOrderId: string | null;
  selectedPotentialTripId?: string | null;
  onSelectOrder: (orderId: string) => void;
  onSelectPotentialTrip?: (trip: PotentialTripCandidate) => void;
}

type SelectedPin =
  | { kind: 'order'; order: DeliveryOrder }
  | { kind: 'potential'; trip: PotentialTripCandidate }
  | { kind: 'courier'; courier: Courier & { liveRating: number; liveReviewCount: number } }
  | null;

type MapLayerFilter = 'all_active' | 'potential' | 'pending' | 'in_transit';

function PotentialTripRoutePolyline({
  trip,
}: {
  trip: PotentialTripCandidate | null;
}) {
  const map = useMap();

  useEffect(() => {
    if (!map || !trip) return;
    const line = new google.maps.Polyline({
      path: [
        { lat: trip.pickupLat, lng: trip.pickupLng },
        { lat: trip.dropoffLat, lng: trip.dropoffLng },
      ],
      geodesic: true,
      strokeColor: '#7c3aed',
      strokeOpacity: 0.85,
      strokeWeight: 4,
      map,
    });
    map.panTo({
      lat: (trip.pickupLat + trip.dropoffLat) / 2,
      lng: (trip.pickupLng + trip.dropoffLng) / 2,
    });
    return () => {
      line.setMap(null);
    };
  }, [map, trip]);

  return null;
}

export function AdminOperationsMap({
  orders,
  couriers,
  potentialTrips = [],
  selectedOrderId,
  selectedPotentialTripId = null,
  onSelectOrder,
  onSelectPotentialTrip,
}: AdminOperationsMapProps) {
  const apiStatus = useApiLoadingStatus();
  const quotaExceeded = useMapsQuotaExceeded();
  const [selectedPin, setSelectedPin] = useState<SelectedPin>(null);
  const [layerFilter, setLayerFilter] = useState<MapLayerFilter>('all_active');
  const [showCouriers, setShowCouriers] = useState(true);

  const mapFailed =
    quotaExceeded ||
    apiStatus === APILoadingStatus.FAILED ||
    apiStatus === APILoadingStatus.AUTH_FAILURE;

  const activeOrders = useMemo(
    () =>
      orders.filter((o) => {
        if (layerFilter === 'potential') return false;
        if (layerFilter === 'pending') return o.status === 'pending';
        if (layerFilter === 'in_transit') {
          return o.status === 'picked_up' || o.status === 'in_transit';
        }
        return (
          o.status === 'pending' ||
          o.status === 'picked_up' ||
          o.status === 'in_transit'
        );
      }),
    [orders, layerFilter]
  );

  const visiblePotentialTrips = useMemo(() => {
    if (layerFilter === 'potential') {
      return potentialTrips;
    }
    if (layerFilter === 'all_active') {
      return potentialTrips.filter((t) => t.kind !== 'pending_order');
    }
    return [];
  }, [potentialTrips, layerFilter]);

  const selectedPotentialTrip = useMemo(
    () =>
      potentialTrips.find((t) => t.id === selectedPotentialTripId) ?? null,
    [potentialTrips, selectedPotentialTripId]
  );

  const availableCouriersCount = useMemo(
    () => couriers.filter((c) => c.isAvailable && !c.isSuspended).length,
    [couriers]
  );

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            خريطة عمليات نواكشوط المباشرة
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {activeOrders.length} طلبات نشطة · {potentialTrips.length} مشاوير محتملة ·{' '}
            {availableCouriersCount} مندوبين متاحين في الميدان
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'all_active', label: 'كل النشطة' },
                { id: 'potential', label: 'المشاوير المحتملة' },
                { id: 'pending', label: 'بانتظار التأكيد' },
                { id: 'in_transit', label: 'قيد التوصيل' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setLayerFilter(f.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  layerFilter === f.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowCouriers((prev) => !prev)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showCouriers
                ? 'border-amber-300 bg-amber-50 text-amber-900'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {showCouriers ? 'إخفاء المندوبين' : 'إظهار المندوبين'}
          </button>
        </div>
      </div>

      <div className="h-[360px] sm:h-[410px] w-full relative bg-slate-100">
        {mapFailed ? (
          <div className="h-full w-full flex flex-col items-center justify-center p-6 text-center bg-slate-50">
            <AlertCircle className="w-8 h-8 text-amber-600 mb-3" />
            <p className="text-sm font-bold text-slate-900 mb-1">
              خريطة العمليات التفاعلية غير متاحة حالياً (تجاوز حصة خرائط جوجل)
            </p>
            <p className="text-xs text-slate-600 max-w-md mb-4">
              يمكنك متابعة جميع الطلبات النشطة والمشاوير المحتملة والكباتن المتاحين مباشرة من الجداول والبطاقات التشغيلية.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 text-xs">
              <span className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 font-semibold text-slate-800 tabular-nums">
                طلبات نشطة: {activeOrders.length}
              </span>
              <span className="px-3 py-1.5 rounded-lg bg-violet-50 border border-violet-200 font-semibold text-violet-900 tabular-nums">
                مشاوير محتملة: {visiblePotentialTrips.length}
              </span>
              <span className="px-3 py-1.5 rounded-lg bg-teal-50 border border-teal-200 font-semibold text-teal-900 tabular-nums">
                كباتن متاحون: {availableCouriersCount}
              </span>
            </div>
          </div>
        ) : (
        <GoogleMap
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          defaultCenter={NOUAKCHOTT_CENTER}
          defaultZoom={12}
          gestureHandling="cooperative"
          disableDefaultUI={false}
          streetViewControl={false}
          mapTypeControl={false}
          className="w-full h-full"
        >
          <PotentialTripRoutePolyline trip={selectedPotentialTrip} />

          {/* Active Orders Pickup & Dropoff Markers */}
          {activeOrders.map((order) => {
            const isSelected = order.id === selectedOrderId;
            return (
              <React.Fragment key={order.id}>
                <AdvancedMarker
                  position={{ lat: order.pickupLat, lng: order.pickupLng }}
                  title={`استلام: ${order.trackingCode}`}
                  onClick={() => {
                    onSelectOrder(order.id);
                    setSelectedPin({ kind: 'order', order });
                  }}
                >
                  <Pin
                    background={isSelected ? '#0f766e' : '#14b8a6'}
                    glyphColor="#ffffff"
                    borderColor="#0f172a"
                    scale={isSelected ? 1.15 : 0.9}
                  />
                </AdvancedMarker>

                <AdvancedMarker
                  position={{ lat: order.dropoffLat, lng: order.dropoffLng }}
                  title={`تسليم: ${order.trackingCode}`}
                  onClick={() => {
                    onSelectOrder(order.id);
                    setSelectedPin({ kind: 'order', order });
                  }}
                >
                  <Pin
                    background={isSelected ? '#0f172a' : '#475569'}
                    glyphColor="#ffffff"
                    borderColor="#ffffff"
                    scale={isSelected ? 1.1 : 0.85}
                  />
                </AdvancedMarker>
              </React.Fragment>
            );
          })}

          {/* Potential Trips Markers (Violet Route Pins) */}
          {visiblePotentialTrips.map((trip) => {
            const isSelected = trip.id === selectedPotentialTripId;
            return (
              <React.Fragment key={trip.id}>
                <AdvancedMarker
                  position={{ lat: trip.pickupLat, lng: trip.pickupLng }}
                  title={`مشوار محتمل: ${trip.title}`}
                  zIndex={isSelected ? 40 : 20}
                  onClick={() => {
                    onSelectPotentialTrip?.(trip);
                    setSelectedPin({ kind: 'potential', trip });
                  }}
                >
                  <Pin
                    background={isSelected ? '#6d28d9' : '#8b5cf6'}
                    glyphColor="#ffffff"
                    borderColor="#ffffff"
                    scale={isSelected ? 1.15 : 0.85}
                  />
                </AdvancedMarker>

                {isSelected && (
                  <AdvancedMarker
                    position={{ lat: trip.dropoffLat, lng: trip.dropoffLng }}
                    title={`وجهة المشوار المحتمل: ${trip.dropoffAddress}`}
                    zIndex={40}
                    onClick={() => {
                      onSelectPotentialTrip?.(trip);
                      setSelectedPin({ kind: 'potential', trip });
                    }}
                  >
                    <Pin
                      background="#4c1d95"
                      glyphColor="#ffffff"
                      borderColor="#ffffff"
                      scale={1.05}
                    />
                  </AdvancedMarker>
                )}
              </React.Fragment>
            );
          })}

          {/* Courier Fleet Position Markers */}
          {showCouriers &&
            couriers.map((courier) => (
              <AdvancedMarker
                key={courier.id}
                position={{ lat: courier.currentLat, lng: courier.currentLng }}
                title={`${courier.name} — ${courier.vehicleLabel}`}
                zIndex={30}
                onClick={() => setSelectedPin({ kind: 'courier', courier })}
              >
                <div className="flex flex-col items-center">
                  <div
                    className={`flex items-center gap-1.5 px-2 py-1 rounded-lg shadow-md border-2 border-white text-xs font-semibold whitespace-nowrap transition-transform hover:scale-105 ${
                      courier.isSuspended
                        ? 'bg-rose-700 text-white'
                        : courier.isAvailable
                          ? 'bg-amber-600 text-white'
                          : 'bg-slate-600 text-slate-100 opacity-90'
                    }`}
                  >
                    {courier.vehicleType === 'motorcycle' ? (
                      <span
                        role="img"
                        aria-label="دراجة نارية"
                        className="text-sm leading-none shrink-0"
                      >
                        🏍️
                      </span>
                    ) : (
                      <Car className="w-4 h-4 shrink-0" aria-hidden="true" />
                    )}
                    <span>{courier.name.split(' ')[0]}</span>
                  </div>
                  <div
                    className={`w-2 h-2 border-r-2 border-b-2 border-white rotate-45 -mt-1 ${
                      courier.isSuspended
                        ? 'bg-rose-700'
                        : courier.isAvailable
                          ? 'bg-amber-600'
                          : 'bg-slate-600'
                    }`}
                  />
                </div>
              </AdvancedMarker>
            ))}

          {selectedPin?.kind === 'order' && (
            <InfoWindow
              position={{
                lat: selectedPin.order.pickupLat,
                lng: selectedPin.order.pickupLng,
              }}
              onCloseClick={() => setSelectedPin(null)}
            >
              <div dir="rtl" className="text-right min-w-[190px] p-1 space-y-1">
                <p className="text-xs font-mono font-bold text-slate-900">
                  {selectedPin.order.trackingCode} ·{' '}
                  {ORDER_STATUS_META[selectedPin.order.status].label}
                </p>
                <p className="text-xs text-slate-700">
                  العميل: {selectedPin.order.customerName}
                </p>
                <p className="text-xs text-slate-600">
                  المندوب: {selectedPin.order.courierName}
                </p>
                <p className="text-xs text-slate-500">
                  إلى: {selectedPin.order.dropoffAddress}
                </p>
              </div>
            </InfoWindow>
          )}

          {selectedPin?.kind === 'potential' && (
            <InfoWindow
              position={{
                lat: selectedPin.trip.pickupLat,
                lng: selectedPin.trip.pickupLng,
              }}
              onCloseClick={() => setSelectedPin(null)}
            >
              <div dir="rtl" className="text-right min-w-[205px] p-1 space-y-1">
                <p className="text-xs font-bold text-violet-900">
                  {selectedPin.trip.title}
                </p>
                <p className="text-[11px] text-slate-700">
                  {selectedPin.trip.pickupAddress} ← {selectedPin.trip.dropoffAddress}
                </p>
                <p className="text-[11px] font-mono text-slate-800 tabular-nums">
                  {selectedPin.trip.distanceKm} كم · {selectedPin.trip.estimatedMinutes} د ·{' '}
                  <strong>
                    {selectedPin.trip.priceSar.toLocaleString('ar-MR')} {CURRENCY_LABEL}
                  </strong>
                </p>
                <p className="text-[11px] text-teal-800 font-medium">
                  {selectedPin.trip.nearestCourier
                    ? `أقرب كابتن: ${selectedPin.trip.nearestCourier.courier.name} (${selectedPin.trip.nearestCourier.distanceToPickupKm} كم)`
                    : 'لا يوجد كابتن متصل قرب النقطة'}
                </p>
              </div>
            </InfoWindow>
          )}

          {selectedPin?.kind === 'courier' && (
            <InfoWindow
              position={{
                lat: selectedPin.courier.currentLat,
                lng: selectedPin.courier.currentLng,
              }}
              onCloseClick={() => setSelectedPin(null)}
            >
              <div dir="rtl" className="text-right min-w-[180px] p-1 space-y-1">
                <p className="text-xs font-bold text-slate-900">
                  {selectedPin.courier.name}
                </p>
                <p className="text-xs text-slate-600">
                  {selectedPin.courier.vehicleLabel} · {selectedPin.courier.cityArea}
                </p>
                <p
                  className={`text-xs font-medium ${
                    selectedPin.courier.isSuspended
                      ? 'text-rose-700'
                      : 'text-teal-800'
                  }`}
                >
                  {selectedPin.courier.isSuspended
                    ? `معلق إدارياً${selectedPin.courier.suspensionReason ? `: ${selectedPin.courier.suspensionReason}` : ''}`
                    : selectedPin.courier.isAvailable
                      ? 'متاح لاستلام طلبات'
                      : 'غير متاح حالياً'}
                </p>
              </div>
            </InfoWindow>
          )}
        </GoogleMap>
        )}
      </div>

      <div className="px-5 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-4">
          <span>
            <strong className="text-teal-700 font-semibold">أخضر:</strong> نقطة الاستلام
          </span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span>
            <strong className="text-violet-700 font-semibold">بنفسجي:</strong> مشوار محتمل
          </span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span>
            <strong className="text-slate-900 font-semibold">داكن:</strong> نقطة التسليم
          </span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Car className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
            <span>/</span>
            <span role="img" aria-label="دراجة نارية" className="text-sm leading-none">
              🏍️
            </span>
            <span>
              <strong className="text-amber-700 font-semibold">موقع المندوب:</strong> سيارة أو دراجة نارية
            </span>
          </span>
        </div>
        <span className="text-slate-500">انقر على أي علامة لعرض تفاصيلها</span>
      </div>
    </div>
  );
}
