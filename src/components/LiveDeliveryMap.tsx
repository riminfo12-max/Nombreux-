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
import { AlertCircle, Car, MapPin, Pause, Play, RefreshCw, Truck } from 'lucide-react';
import type { OrderStatus, VehicleType } from '../types';
import { NOUAKCHOTT_CENTER, ORDER_STATUS_META } from '../data/catalog';
import {
  checkAndTriggerMapsQuotaError,
  getMapsQuotaExceeded,
  useMapsQuotaExceeded,
} from '../utils/mapsQuota';

interface LatLngPoint {
  lat: number;
  lng: number;
}

interface LiveDeliveryMapProps {
  pickup: LatLngPoint;
  pickupLabel: string;
  dropoff: LatLngPoint;
  dropoffLabel: string;
  courierName: string;
  vehicleType: VehicleType;
  status: OrderStatus;
  routeProgress: number;
  trackingCode: string;
  onLiveProgressChange?: (progress: number) => void;
}

function useAdvancedMarkerRef() {
  const [marker, setMarker] =
    useState<google.maps.marker.AdvancedMarkerElement | null>(null);
  const refCallback = useCallback(
    (m: google.maps.marker.AdvancedMarkerElement | null) => {
      setMarker(m);
    },
    []
  );
  return [refCallback, marker] as const;
}

function haversineKm(a: LatLngPoint, b: LatLngPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinDLng * sinDLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function interpolateAlongPath(
  path: LatLngPoint[],
  progressPercent: number
): LatLngPoint {
  if (path.length === 0) return { lat: NOUAKCHOTT_CENTER.lat, lng: NOUAKCHOTT_CENTER.lng };
  if (path.length === 1 || progressPercent <= 0) return path[0];
  if (progressPercent >= 100) return path[path.length - 1];

  const ratio = Math.max(0, Math.min(1, progressPercent / 100));
  const scaled = ratio * (path.length - 1);
  const idx = Math.floor(scaled);
  const frac = scaled - idx;
  const p1 = path[idx];
  const p2 = path[Math.min(idx + 1, path.length - 1)];

  return {
    lat: p1.lat + (p2.lat - p1.lat) * frac,
    lng: p1.lng + (p2.lng - p1.lng) * frac,
  };
}

interface RouteLayerProps {
  originLat: number;
  originLng: number;
  destLat: number;
  destLng: number;
  travelMode: google.maps.TravelModeString;
  onPathComputed: (
    path: LatLngPoint[],
    distanceMeters: number,
    durationMillis: number
  ) => void;
  onRouteError: (msg: string | null) => void;
  retryNonce: number;
}

function RouteLayer({
  originLat,
  originLng,
  destLat,
  destLng,
  travelMode,
  onPathComputed,
  onRouteError,
  retryNonce,
}: RouteLayerProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: ReturnType<typeof google.maps.routes.Route.computeRoutes>;
  } | null>(null);

  const onPathComputedRef = useRef(onPathComputed);
  const onRouteErrorRef = useRef(onRouteError);

  useEffect(() => {
    onPathComputedRef.current = onPathComputed;
    onRouteErrorRef.current = onRouteError;
  });

  const requestKey = `${originLat.toFixed(5)},${originLng.toFixed(5)}->${destLat.toFixed(5)},${destLng.toFixed(5)}:${travelMode}:${retryNonce}`;

  useEffect(() => {
    if (!routesLib || !map || getMapsQuotaExceeded()) return;

    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    let activePromise: ReturnType<typeof google.maps.routes.Route.computeRoutes>;

    if (inFlightRef.current?.key === requestKey) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: { lat: originLat, lng: originLng },
        destination: { lat: destLat, lng: destLng },
        travelMode,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onRouteErrorRef.current(null);

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;

        if (!routes || routes.length === 0) {
          onRouteErrorRef.current('لم يتم العثور على مسار بين النقطتين.');
          return;
        }

        const primaryRoute = routes[0];
        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: '#0F766E',
            strokeWeight: 5,
            strokeOpacity: 0.92,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, 56);
        }

        const pathPoints: LatLngPoint[] = (primaryRoute.path ?? []).map((pt) => {
          const maybeFn = pt as unknown as { lat: number | (() => number); lng: number | (() => number) };
          return {
            lat: typeof maybeFn.lat === 'function' ? maybeFn.lat() : Number(maybeFn.lat),
            lng: typeof maybeFn.lng === 'function' ? maybeFn.lng() : Number(maybeFn.lng),
          };
        });

        onPathComputedRef.current(
          pathPoints,
          primaryRoute.distanceMeters ?? 0,
          primaryRoute.durationMillis ?? 0
        );
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        // Keep lastFetchedKeyRef latched so failed requests never auto-retry
        lastFetchedKeyRef.current = requestKey;

        checkAndTriggerMapsQuotaError(err);
        onRouteErrorRef.current('تعذر تحميل المسار المباشر حالياً. تم عرض خط التتبع التقريبي.');
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, requestKey, originLat, originLng, destLat, destLng, travelMode]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

export function LiveDeliveryMap({
  pickup,
  pickupLabel,
  dropoff,
  dropoffLabel,
  courierName,
  vehicleType,
  status,
  routeProgress,
  trackingCode,
  onLiveProgressChange,
}: LiveDeliveryMapProps) {
  const apiStatus = useApiLoadingStatus();
  const quotaExceeded = useMapsQuotaExceeded();
  const [routePath, setRoutePath] = useState<LatLngPoint[]>([]);
  const [distanceMeters, setDistanceMeters] = useState<number>(0);
  const [durationMillis, setDurationMillis] = useState<number>(0);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const [animatedProgress, setAnimatedProgress] = useState<number>(routeProgress);
  const [isLiveSimulating, setIsLiveSimulating] = useState<boolean>(
    status === 'in_transit' || status === 'picked_up'
  );
  const [activeInfo, setActiveInfo] = useState<'pickup' | 'courier' | 'dropoff' | null>(
    null
  );

  const [pickupRef, pickupMarker] = useAdvancedMarkerRef();
  const [courierRef, courierMarker] = useAdvancedMarkerRef();
  const [dropoffRef, dropoffMarker] = useAdvancedMarkerRef();

  const onLiveProgressChangeRef = useRef(onLiveProgressChange);
  useEffect(() => {
    onLiveProgressChangeRef.current = onLiveProgressChange;
  });

  // Sync baseline progress when order or status changes
  useEffect(() => {
    setAnimatedProgress(routeProgress);
    setIsLiveSimulating(status === 'in_transit' || status === 'picked_up');
  }, [routeProgress, status, trackingCode]);

  // Notify parent of progress changes strictly after render commit
  useEffect(() => {
    onLiveProgressChangeRef.current?.(Math.round(animatedProgress));
  }, [animatedProgress]);

  // Smooth live courier movement along computed Google Maps road path
  useEffect(() => {
    if (!isLiveSimulating) return;
    if (status === 'delivered' || status === 'cancelled' || status === 'pending') {
      return;
    }

    const maxTarget = status === 'picked_up' ? 45 : 96;
    const interval = window.setInterval(() => {
      setAnimatedProgress((prev) =>
        prev >= maxTarget ? (status === 'picked_up' ? 22 : 52) : prev + 0.8
      );
    }, 650);

    return () => window.clearInterval(interval);
  }, [isLiveSimulating, status]);

  const effectivePath = useMemo<LatLngPoint[]>(() => {
    if (routePath.length >= 2) return routePath;
    // Straight interpolated fallback path if Routes API hasn't returned yet
    const steps = 20;
    const pts: LatLngPoint[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      pts.push({
        lat: pickup.lat + (dropoff.lat - pickup.lat) * t,
        lng: pickup.lng + (dropoff.lng - pickup.lng) * t,
      });
    }
    return pts;
  }, [routePath, pickup.lat, pickup.lng, dropoff.lat, dropoff.lng]);

  const courierPosition = useMemo(
    () => interpolateAlongPath(effectivePath, animatedProgress),
    [effectivePath, animatedProgress]
  );

  const totalDistanceKm = useMemo(() => {
    if (distanceMeters > 0) return distanceMeters / 1000;
    return Math.max(1.5, haversineKm(pickup, dropoff) * 1.25);
  }, [distanceMeters, pickup, dropoff]);

  const totalMinutes = useMemo(() => {
    if (durationMillis > 0) return Math.max(5, Math.round(durationMillis / 60000));
    return Math.max(12, Math.round(totalDistanceKm * 2.7));
  }, [durationMillis, totalDistanceKm]);

  const remainingKm = Math.max(
    0,
    Math.round(totalDistanceKm * (1 - animatedProgress / 100) * 10) / 10
  );
  const remainingMinutes = Math.max(
    0,
    Math.round(totalMinutes * (1 - animatedProgress / 100))
  );

  const travelMode: google.maps.TravelModeString =
    vehicleType === 'motorcycle' ? 'TWO_WHEELER' : 'DRIVING';

  const handlePathComputed = useCallback(
    (path: LatLngPoint[], dist: number, dur: number) => {
      setRoutePath(path);
      setDistanceMeters(dist);
      setDurationMillis(dur);
    },
    []
  );

  const centerPoint = useMemo(
    () => ({
      lat: (pickup.lat + dropoff.lat) / 2,
      lng: (pickup.lng + dropoff.lng) / 2,
    }),
    [pickup.lat, pickup.lng, dropoff.lat, dropoff.lng]
  );

  const mapFailed =
    quotaExceeded ||
    apiStatus === APILoadingStatus.FAILED ||
    apiStatus === APILoadingStatus.AUTH_FAILURE;

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Map Telemetry Strip */}
      <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4 bg-slate-50/70">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="font-mono font-semibold text-slate-900 tabular-nums">
            {trackingCode}
          </span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span className="font-medium text-teal-800">
            {ORDER_STATUS_META[status].label}
          </span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span className="text-slate-600">
            المسافة المتبقية:{' '}
            <strong className="font-mono text-slate-900 tabular-nums">
              {remainingKm} كم
            </strong>
          </span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span className="text-slate-600">
            الوصول المتوقع:{' '}
            <strong className="font-mono text-slate-900 tabular-nums">
              {status === 'delivered' ? 'وصلت الشحنة' : `${remainingMinutes} د`}
            </strong>
          </span>
        </div>

        {(status === 'picked_up' || status === 'in_transit') && (
          <button
            type="button"
            onClick={() => setIsLiveSimulating((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isLiveSimulating ? (
              <>
                <Pause className="w-3.5 h-3.5 text-teal-700" />
                <span>إيقاف تتبع الحركة</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 text-teal-700" />
                <span>استئناف تتبع الحركة</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Explicit-Height Map Viewport (CF2) */}
      <div className="relative w-full h-[380px] sm:h-[440px] lg:h-[480px] bg-slate-100">
        {mapFailed ? (
          <div className="h-full flex flex-col items-center justify-center p-6 text-center">
            <AlertCircle className="w-8 h-8 text-amber-600 mb-3" />
            <p className="text-sm font-semibold text-slate-900 mb-1">
              تعذر تحميل خريطة التتبع التفاعلية
            </p>
            <p className="text-xs text-slate-600 max-w-md mb-4">
              يرجى التحقق من الاتصال أو إعدادات مفتاح خرائط جوجل. يمكنك متابعة مراحل الشحنة من الجدول الزمني أدناه.
            </p>
          </div>
        ) : (
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={centerPoint}
            defaultZoom={12}
            gestureHandling="greedy"
            disableDefaultUI={false}
            mapTypeControl={false}
            streetViewControl={false}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            style={{ width: '100%', height: '100%' }}
          >
            <RouteLayer
              originLat={pickup.lat}
              originLng={pickup.lng}
              destLat={dropoff.lat}
              destLng={dropoff.lng}
              travelMode={travelMode}
              onPathComputed={handlePathComputed}
              onRouteError={setRouteError}
              retryNonce={retryNonce}
            />

            {/* Pickup Pin */}
            <AdvancedMarker
              ref={pickupRef}
              position={pickup}
              title={`نقطة الاستلام: ${pickupLabel}`}
              onClick={() => setActiveInfo('pickup')}
            >
              <Pin
                background="#0F766E"
                borderColor="#115E59"
                glyphColor="#FFFFFF"
                scale={1.05}
              />
            </AdvancedMarker>

            {/* Dropoff Pin */}
            <AdvancedMarker
              ref={dropoffRef}
              position={dropoff}
              title={`نقطة التسليم: ${dropoffLabel}`}
              onClick={() => setActiveInfo('dropoff')}
            >
              <Pin
                background="#0F172A"
                borderColor="#020617"
                glyphColor="#FFFFFF"
                scale={1.05}
              />
            </AdvancedMarker>

            {/* Live Courier Pin */}
            {status !== 'cancelled' && (
              <AdvancedMarker
                ref={courierRef}
                position={courierPosition}
                title={`المندوب: ${courierName}`}
                zIndex={40}
                onClick={() => setActiveInfo('courier')}
              >
                <div className="flex flex-col items-center">
                  <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-teal-700 text-white shadow-lg border-2 border-white text-xs font-semibold whitespace-nowrap">
                    {vehicleType === 'motorcycle' ? (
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
                    <span>{courierName}</span>
                  </div>
                  <div className="w-2.5 h-2.5 bg-teal-700 border-r-2 border-b-2 border-white rotate-45 -mt-1.5 shadow-sm" />
                </div>
              </AdvancedMarker>
            )}

            {activeInfo === 'pickup' && pickupMarker && (
              <InfoWindow
                anchor={pickupMarker}
                onCloseClick={() => setActiveInfo(null)}
              >
                <div dir="rtl" className="p-1 text-right max-w-[220px]">
                  <p className="text-xs font-bold text-teal-800 mb-0.5">
                    نقطة الاستلام
                  </p>
                  <p className="text-xs text-slate-700">{pickupLabel}</p>
                </div>
              </InfoWindow>
            )}

            {activeInfo === 'dropoff' && dropoffMarker && (
              <InfoWindow
                anchor={dropoffMarker}
                onCloseClick={() => setActiveInfo(null)}
              >
                <div dir="rtl" className="p-1 text-right max-w-[220px]">
                  <p className="text-xs font-bold text-slate-900 mb-0.5">
                    نقطة التسليم
                  </p>
                  <p className="text-xs text-slate-700">{dropoffLabel}</p>
                </div>
              </InfoWindow>
            )}

            {activeInfo === 'courier' && courierMarker && (
              <InfoWindow
                anchor={courierMarker}
                onCloseClick={() => setActiveInfo(null)}
              >
                <div dir="rtl" className="p-1 text-right max-w-[230px]">
                  <p className="text-xs font-bold text-teal-800 mb-0.5">
                    المندوب: {courierName}
                  </p>
                  <p className="text-xs text-slate-700">
                    نسبة إنجاز المسار: {Math.round(animatedProgress)}٪ · المتبقي{' '}
                    {remainingKm} كم
                  </p>
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
        )}
      </div>

      {/* Route Error Notice (with manual retry, never auto-retry) */}
      {routeError && (
        <div className="px-5 py-2.5 bg-amber-50 border-t border-amber-200 flex items-center justify-between gap-3 text-xs text-amber-900">
          <span>{routeError}</span>
          <button
            type="button"
            onClick={() => setRetryNonce((n) => n + 1)}
            className="inline-flex items-center gap-1 font-semibold underline hover:text-amber-700 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>إعادة حساب المسار</span>
          </button>
        </div>
      )}

      {/* Map Legend & Route Progress Bar */}
      <div className="px-5 py-3.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-teal-700" />
            <span>الاستلام: {pickupLabel}</span>
          </span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Truck className="w-3.5 h-3.5 text-slate-900" />
            <span>التسليم: {dropoffLabel}</span>
          </span>
          {status !== 'cancelled' && (
            <>
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-teal-800">
                {vehicleType === 'motorcycle' ? (
                  <span role="img" aria-label="دراجة نارية" className="text-sm leading-none">
                    🏍️
                  </span>
                ) : (
                  <Car className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                )}
                <span>المندوب: {courierName}</span>
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-3 min-w-[180px]">
          <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-teal-700 transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(0, animatedProgress))}%` }}
            />
          </div>
          <span className="font-mono font-semibold text-slate-900 tabular-nums">
            {Math.round(animatedProgress)}٪
          </span>
        </div>
      </div>
    </div>
  );
}
