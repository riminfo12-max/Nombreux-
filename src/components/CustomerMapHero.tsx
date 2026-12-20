import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
  type MapMouseEvent,
} from '@vis.gl/react-google-maps';
import {
  ArrowLeft,
  Car,
  Check,
  ChevronLeft,
  Compass,
  Loader2,
  LocateFixed,
  MapPin,
  Menu,
  Package,
  Search,
  Snowflake,
  ShoppingBag,
  FileText,
  Tag,
  Truck,
  X,
} from 'lucide-react';
import {
  CURRENCY_LABEL,
  NOUAKCHOTT_CENTER,
  SERVICE_OPTIONS,
} from '../data/catalog';
import { useAutocompleteSuggestions } from '../hooks/useNouakchottPlaces';
import {
  checkAndTriggerMapsQuotaError,
  getMapsQuotaExceeded,
  useMapsQuotaExceeded,
} from '../utils/mapsQuota';
import type { CityLocation, Courier, PromoCode, ServiceType } from '../types';
import { VALIDATION_LIMITS } from '../types';

export interface MapPointSelection {
  name: string;
  lat: number;
  lng: number;
  userSet: boolean;
}

interface CustomerMapHeroProps {
  couriers: Array<Courier & { liveRating: number; liveReviewCount: number }>;
  suggestedPlaces: CityLocation[];
  serviceType: ServiceType;
  onSelectServiceType: (service: ServiceType) => void;
  pickupPoint: MapPointSelection;
  dropoffPoint: MapPointSelection;
  onChangePickup: (point: MapPointSelection) => void;
  onChangeDropoff: (point: MapPointSelection) => void;
  quote: { priceSar: number; estimatedMinutes: number; distanceKm: number };
  basePriceSar?: number;
  promoInput?: string;
  onChangePromoInput?: (val: string) => void;
  appliedPromo?: PromoCode | null;
  promoDiscountAmount?: number;
  promoError?: string | null;
  checkingPromo?: boolean;
  onApplyPromo?: () => void;
  onClearPromo?: () => void;
  onRequestDelivery: () => void;
  onJumpToTracking: () => void;
  onOpenCaptain?: () => void;
}

function getServiceIcon(serviceId: ServiceType) {
  switch (serviceId) {
    case 'express':
      return Package;
    case 'documents':
      return FileText;
    case 'errands':
      return ShoppingBag;
    case 'cold':
      return Snowflake;
    default:
      return Package;
  }
}

function checkPlacesQuotaError(err: unknown) {
  checkAndTriggerMapsQuotaError(err);
}

function CustomerMapCamera({
  panTarget,
}: {
  panTarget: { lat: number; lng: number; seq: number } | null;
}) {
  const map = useMap();

  useEffect(() => {
    if (!map || !panTarget) return;
    map.panTo({ lat: panTarget.lat, lng: panTarget.lng });
    const currentZoom = map.getZoom();
    if (typeof currentZoom === 'number' && currentZoom < 13) {
      map.setZoom(14);
    }
  }, [map, panTarget]);

  return null;
}

function CustomerRouteOverlay({
  pickupLat,
  pickupLng,
  dropoffLat,
  dropoffLng,
  enabled,
}: {
  pickupLat: number;
  pickupLng: number;
  dropoffLat: number;
  dropoffLng: number;
  enabled: boolean;
}) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const inFlightRef = useRef(false);
  const lastFetchedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!map || !routesLib || !enabled || getMapsQuotaExceeded()) return;
    if (
      Math.abs(pickupLat - dropoffLat) < 0.0005 &&
      Math.abs(pickupLng - dropoffLng) < 0.0005
    ) {
      return;
    }

    const reqKey = `${pickupLat.toFixed(4)},${pickupLng.toFixed(4)}->${dropoffLat.toFixed(4)},${dropoffLng.toFixed(4)}`;
    if (lastFetchedKeyRef.current === reqKey || inFlightRef.current) return;

    let cancelled = false;
    let activePolyline: google.maps.Polyline | null = null;
    inFlightRef.current = true;

    routesLib.Route.computeRoutes({
      origin: { lat: pickupLat, lng: pickupLng },
      destination: { lat: dropoffLat, lng: dropoffLng },
      travelMode: google.maps.TravelMode.DRIVING,
      fields: ['path'],
    })
      .then((response) => {
        if (cancelled) return;
        lastFetchedKeyRef.current = reqKey;
        const route = response.routes?.[0];
        if (!route?.path?.length) return;

        const pathCoords: google.maps.LatLngLiteral[] = route.path.map((pt) => {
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

        activePolyline = new google.maps.Polyline({
          path: pathCoords,
          geodesic: true,
          strokeColor: '#0F766E',
          strokeOpacity: 0.9,
          strokeWeight: 5,
          map,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        lastFetchedKeyRef.current = reqKey;
        checkPlacesQuotaError(err);
      })
      .finally(() => {
        inFlightRef.current = false;
      });

    return () => {
      cancelled = true;
      if (activePolyline) {
        activePolyline.setMap(null);
      }
    };
  }, [map, routesLib, enabled, pickupLat, pickupLng, dropoffLat, dropoffLng]);

  return null;
}

export function CustomerMapHero({
  couriers,
  suggestedPlaces,
  serviceType,
  onSelectServiceType,
  pickupPoint,
  dropoffPoint,
  onChangePickup,
  onChangeDropoff,
  quote,
  basePriceSar,
  promoInput = '',
  onChangePromoInput,
  appliedPromo = null,
  promoDiscountAmount = 0,
  promoError = null,
  checkingPromo = false,
  onApplyPromo,
  onClearPromo,
  onRequestDelivery,
  onJumpToTracking,
  onOpenCaptain,
}: CustomerMapHeroProps) {
  const apiStatus = useApiLoadingStatus();
  const quotaExceeded = useMapsQuotaExceeded();
  const [isServicesDrawerOpen, setIsServicesDrawerOpen] = useState(false);
  const [searchTarget, setSearchTarget] = useState<'dropoff' | 'pickup'>('dropoff');
  const [searchQuery, setSearchQuery] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isResolvingPlace, setIsResolvingPlace] = useState(false);
  const [geoBusy, setGeoBusy] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const [panTarget, setPanTarget] = useState<{
    lat: number;
    lng: number;
    seq: number;
  } | null>(null);

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const autoLocatedRef = useRef(false);

  const availableCouriers = useMemo(
    () => couriers.filter((c) => c.isPublic && c.isAvailable && !c.isSuspended),
    [couriers]
  );

  const activeServiceMeta = useMemo(
    () =>
      SERVICE_OPTIONS.find((s) => s.id === serviceType) ?? SERVICE_OPTIONS[0],
    [serviceType]
  );

  const { suggestions, isLoading, error, retry, resetSession } =
    useAutocompleteSuggestions(searchQuery, {
      locationBias: {
        center: NOUAKCHOTT_CENTER,
        radius: 22000,
      },
      includedRegionCodes: ['mr'],
      language: 'ar',
      region: 'MR',
    });

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const triggerPan = (lat: number, lng: number) => {
    setPanTarget((prev) => ({ lat, lng, seq: (prev?.seq ?? 0) + 1 }));
  };

  const applyLocationSelection = (loc: {
    name: string;
    lat: number;
    lng: number;
  }) => {
    const nextPoint: MapPointSelection = {
      name: loc.name,
      lat: loc.lat,
      lng: loc.lng,
      userSet: true,
    };
    if (searchTarget === 'pickup') {
      onChangePickup(nextPoint);
      setSearchTarget('dropoff');
    } else {
      onChangeDropoff(nextPoint);
    }
    setSearchQuery(loc.name);
    setIsDropdownOpen(false);
    setGeoMessage(null);
    triggerPan(loc.lat, loc.lng);
  };

  useEffect(() => {
    if (autoLocatedRef.current || pickupPoint.userSet) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    autoLocatedRef.current = true;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        onChangePickup({
          name: 'موقعي الحالي',
          lat: latitude,
          lng: longitude,
          userSet: true,
        });
        triggerPan(latitude, longitude);
      },
      () => {
        // Silent fallback to default Nouakchott center if permission denied
      },
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 60000 }
    );
  }, [onChangePickup, pickupPoint.userSet]);

  const handleSelectPrediction = async (
    suggestion: google.maps.places.AutocompleteSuggestion
  ) => {
    const pred = suggestion.placePrediction;
    if (!pred) return;

    const fallbackName = pred.text?.text || searchQuery;
    setIsResolvingPlace(true);
    try {
      const place = pred.toPlace();
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location'],
      });
      const loc = place.location;
      if (loc) {
        const lat =
          typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
        const lng =
          typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
        const label =
          place.displayName && place.formattedAddress
            ? `${place.displayName} — ${place.formattedAddress}`
            : place.formattedAddress || place.displayName || fallbackName;
        applyLocationSelection({ name: label, lat, lng });
      } else {
        applyLocationSelection({
          name: fallbackName,
          lat: NOUAKCHOTT_CENTER.lat,
          lng: NOUAKCHOTT_CENTER.lng,
        });
      }
      resetSession();
    } catch (err) {
      checkPlacesQuotaError(err);
      applyLocationSelection({
        name: fallbackName,
        lat: NOUAKCHOTT_CENTER.lat,
        lng: NOUAKCHOTT_CENTER.lng,
      });
    } finally {
      setIsResolvingPlace(false);
    }
  };

  const handleMapClick = (ev: MapMouseEvent) => {
    const ll = ev.detail.latLng;
    if (!ll) return;
    const coordsLabel =
      searchTarget === 'pickup'
        ? `نقطة استلام محددة (${ll.lat.toFixed(4)}, ${ll.lng.toFixed(4)})`
        : `وجهة محددة (${ll.lat.toFixed(4)}, ${ll.lng.toFixed(4)})`;
    applyLocationSelection({
      name: coordsLabel,
      lat: ll.lat,
      lng: ll.lng,
    });
  };

  const handleDetectMyLocation = () => {
    if (!navigator.geolocation) {
      setGeoMessage('المتصفح لا يدعم تحديد الموقع التلقائي.');
      return;
    }
    setGeoBusy(true);
    setGeoMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoBusy(false);
        const { latitude, longitude } = pos.coords;
        onChangePickup({
          name: 'موقعي الحالي',
          lat: latitude,
          lng: longitude,
          userSet: true,
        });
        setSearchTarget('dropoff');
        triggerPan(latitude, longitude);
      },
      () => {
        setGeoBusy(false);
        setGeoMessage('تعذر الوصول إلى موقعك الحالي، يمكنك البحث أو النقر على الخريطة.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const mapFailed =
    quotaExceeded ||
    apiStatus === APILoadingStatus.FAILED ||
    apiStatus === APILoadingStatus.AUTH_FAILURE;

  const showSuggestionsBox =
    isDropdownOpen &&
    (searchQuery.trim().length >= 2 || suggestedPlaces.length > 0 || mapFailed);

  return (
    <section
      id="customer-map"
      aria-label="خريطة نواكشوط التفاعلية للزبون"
      className="relative w-full h-[calc(100dvh-4rem)] min-h-[460px] sm:min-h-[540px] bg-slate-200 overflow-hidden"
    >
      {/* 1. Full-Viewport Map Canvas */}
      <div className="absolute inset-0">
        {mapFailed ? (
          <div
            onClick={() =>
              applyLocationSelection({
                name: 'نواكشوط — وسط المدينة',
                lat: NOUAKCHOTT_CENTER.lat,
                lng: NOUAKCHOTT_CENTER.lng,
              })
            }
            className="w-full h-full bg-[#DCE4E0] relative flex items-center justify-center cursor-crosshair"
          >
            <svg
              className="absolute inset-0 w-full h-full opacity-50"
              xmlns="http://www.w3.org/2000/svg"
            >
              <defs>
                <pattern
                  id="nkc-customer-grid"
                  width="48"
                  height="48"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M 48 0 L 0 0 0 48"
                    fill="none"
                    stroke="#94A3B8"
                    strokeWidth="0.6"
                  />
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill="url(#nkc-customer-grid)" />
            </svg>
            <div className="relative z-10 bg-white/95 border border-slate-200 rounded-xl px-5 py-4 text-center max-w-sm shadow-md">
              <p className="text-sm font-bold text-slate-900 mb-1">
                خريطة نواكشوط (وضع الاحتياط)
              </p>
              <p className="text-xs text-slate-600">
                يمكنك البحث في الخانة العلوية أو اختيار الخدمة من القائمة الجانبية لإرسال طلبك مباشرة.
              </p>
            </div>
          </div>
        ) : (
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={NOUAKCHOTT_CENTER}
            defaultZoom={13}
            gestureHandling="greedy"
            mapTypeControl={false}
            streetViewControl={false}
            fullscreenControl={false}
            onClick={handleMapClick}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            style={{ width: '100%', height: '100%' }}
          >
            <CustomerMapCamera panTarget={panTarget} />
            <CustomerRouteOverlay
              pickupLat={pickupPoint.lat}
              pickupLng={pickupPoint.lng}
              dropoffLat={dropoffPoint.lat}
              dropoffLng={dropoffPoint.lng}
              enabled={pickupPoint.userSet || dropoffPoint.userSet}
            />

            {/* Nearby Available Couriers */}
            {availableCouriers.map((courier) => (
              <AdvancedMarker
                key={courier.id}
                position={{ lat: courier.currentLat, lng: courier.currentLng }}
                title={`${courier.name} — ${courier.vehicleLabel}`}
              >
                <div className="flex flex-col items-center">
                  <div className="w-9 h-9 rounded-full bg-white border-2 border-teal-700 text-teal-800 shadow-md flex items-center justify-center">
                    {courier.vehicleType === 'motorcycle' ? (
                      <span className="text-sm leading-none" aria-hidden="true">
                        🏍️
                      </span>
                    ) : courier.vehicleType === 'van' ? (
                      <Truck className="w-4 h-4" />
                    ) : (
                      <Car className="w-4 h-4" />
                    )}
                  </div>
                </div>
              </AdvancedMarker>
            ))}

            {/* Pickup Pin */}
            <AdvancedMarker
              position={{ lat: pickupPoint.lat, lng: pickupPoint.lng }}
              title={`الاستلام: ${pickupPoint.name}`}
            >
              <Pin
                background="#0F766E"
                borderColor="#115E59"
                glyphColor="#FFFFFF"
                scale={1.05}
              />
            </AdvancedMarker>

            {/* Dropoff / Searched Destination Pin */}
            <AdvancedMarker
              position={{ lat: dropoffPoint.lat, lng: dropoffPoint.lng }}
              title={`التسليم: ${dropoffPoint.name}`}
            >
              <Pin
                background="#0F172A"
                borderColor="#020617"
                glyphColor="#FFFFFF"
                scale={1.1}
              />
            </AdvancedMarker>
          </GoogleMap>
        )}
      </div>

      {/* 2. Floating Top Bar: Services Side Menu Trigger + Top Search Box */}
      <div className="absolute top-3 sm:top-4 inset-x-2.5 sm:inset-x-6 z-20 pointer-events-none">
        <div className="max-w-4xl mx-auto flex flex-col gap-2">
          <div className="flex items-stretch gap-2 sm:gap-2.5 pointer-events-auto">
            {/* Services Side Menu Trigger (RTL Start / Right Side) */}
            <button
              type="button"
              onClick={() => setIsServicesDrawerOpen(true)}
              aria-label="فتح القائمة الجانبية للخدمات"
              className="min-h-[46px] sm:min-h-[48px] px-3 sm:px-4 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 shadow-lg text-slate-900 inline-flex items-center gap-1.5 sm:gap-2 shrink-0 cursor-pointer transition-colors"
            >
              <Menu className="w-5 h-5 text-teal-700 shrink-0" />
              <span className="text-xs sm:text-sm font-bold whitespace-nowrap hidden min-[390px]:inline">
                الخدمات
              </span>
            </button>

            {/* Top Places Search Input */}
            <div ref={searchContainerRef} className="relative flex-1 min-w-0">
              <div className="min-h-[48px] bg-white border border-slate-200 rounded-xl shadow-lg flex items-center gap-2 px-3">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onFocus={() => setIsDropdownOpen(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setIsDropdownOpen(true);
                  }}
                  placeholder={
                    searchTarget === 'pickup'
                      ? 'ابحث عن نقطة انطلاق جديدة...'
                      : 'إلى أين تريد التوصيل؟'
                  }
                  aria-label="البحث عن موقع على خريطة نواكشوط"
                  className="w-full py-2.5 text-sm text-slate-900 placeholder:text-slate-400 bg-transparent focus:outline-none"
                />
                {(isLoading || isResolvingPlace) && (
                  <Loader2 className="w-4 h-4 text-teal-700 animate-spin shrink-0" />
                )}
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      resetSession();
                    }}
                    aria-label="مسح البحث"
                    className="p-1 rounded-md text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}

                {/* GPS Locate Button */}
                <button
                  type="button"
                  onClick={handleDetectMyLocation}
                  disabled={geoBusy}
                  title="استخدام موقعي الحالي كنقطة انطلاق"
                  aria-label="استخدام موقعي الحالي"
                  className="min-h-[36px] min-w-[36px] rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                >
                  {geoBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <LocateFixed className="w-4 h-4" />
                  )}
                </button>
              </div>

              {/* Compact Pickup Indicator: Always Current Location unless user taps Change */}
              <div className="mt-1.5 flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-white/95 backdrop-blur border border-slate-200/90 shadow-sm text-xs">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-teal-600 shrink-0" />
                  <span className="text-slate-500 shrink-0">الانطلاق:</span>
                  <span className="font-semibold text-slate-900 truncate">
                    {pickupPoint.name}
                  </span>
                </div>
                {searchTarget === 'pickup' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchTarget('dropoff');
                      setSearchQuery('');
                    }}
                    className="text-[11px] font-bold text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    إلغاء
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchTarget('pickup');
                      setSearchQuery('');
                      setIsDropdownOpen(true);
                      searchInputRef.current?.focus();
                    }}
                    className="text-[11px] font-bold text-teal-700 hover:text-teal-900 underline underline-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    تغيير
                  </button>
                )}
              </div>

              {/* Autocomplete & Suggested Districts Dropdown */}
              {showSuggestionsBox && (
                <div className="absolute inset-x-0 top-full mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden max-h-72 overflow-y-auto z-30">
                  {/* Mobile target toggle inside dropdown */}
                  <div className="sm:hidden flex items-center justify-between gap-2 px-3 py-2 border-b border-slate-100 bg-slate-50">
                    <span className="text-xs text-slate-600">تحديد البحث لـ:</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setSearchTarget('dropoff')}
                        className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                          searchTarget === 'dropoff'
                            ? 'bg-slate-900 text-white'
                            : 'bg-white border border-slate-200 text-slate-700'
                        }`}
                      >
                        الوجهة
                      </button>
                      <button
                        type="button"
                        onClick={() => setSearchTarget('pickup')}
                        className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                          searchTarget === 'pickup'
                            ? 'bg-teal-700 text-white'
                            : 'bg-white border border-slate-200 text-slate-700'
                        }`}
                      >
                        الاستلام
                      </button>
                    </div>
                  </div>

                  {(error || quotaExceeded) && (
                    <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-100 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                      <span>تعذر جلب اقتراحات الأماكن مؤقتاً — يمكنك كتابة العنوان واعتماده مباشرة.</span>
                      <div className="flex items-center gap-2">
                        {searchQuery.trim().length >= 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              applyLocationSelection({
                                name: searchQuery.trim(),
                                lat:
                                  searchTarget === 'pickup'
                                    ? pickupPoint.lat
                                    : dropoffPoint.lat,
                                lng:
                                  searchTarget === 'pickup'
                                    ? pickupPoint.lng
                                    : dropoffPoint.lng,
                              })
                            }
                            className="px-2.5 py-1 rounded bg-teal-700 text-white font-semibold cursor-pointer"
                          >
                            اعتماد «{searchQuery.trim()}»
                          </button>
                        )}
                        {!quotaExceeded && (
                          <button
                            type="button"
                            onClick={retry}
                            className="underline font-semibold cursor-pointer"
                          >
                            إعادة المحاولة
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {searchQuery.trim().length >= 2 &&
                    suggestions.map((sug, idx) => {
                      const pred = sug.placePrediction;
                      if (!pred) return null;
                      return (
                        <button
                          key={pred.placeId || `sug-${idx}`}
                          type="button"
                          onClick={() => void handleSelectPrediction(sug)}
                          className="w-full text-right px-4 py-3 text-sm text-slate-800 hover:bg-teal-50/70 border-b border-slate-100 last:border-b-0 flex items-start gap-2.5 cursor-pointer transition-colors"
                        >
                          <MapPin className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
                          <span className="truncate">
                            {pred.text?.text || 'موقع في نواكشوط'}
                          </span>
                        </button>
                      );
                    })}

                  {suggestedPlaces.length > 0 && (
                    <div className="p-2.5 bg-slate-50/90 border-t border-slate-100">
                      <p className="text-[11px] font-semibold text-slate-500 px-1.5 mb-2">
                        أحياء ومعالم مقترحة في نواكشوط
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {suggestedPlaces.slice(0, 6).map((place) => (
                          <button
                            key={place.id}
                            type="button"
                            onClick={() =>
                              applyLocationSelection({
                                name: place.name,
                                lat: place.lat,
                                lng: place.lng,
                              })
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:border-teal-600 text-xs text-slate-800 cursor-pointer transition-colors"
                          >
                            {place.district}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {geoMessage && (
            <div className="pointer-events-auto self-start bg-white/95 border border-amber-200 text-amber-900 rounded-lg px-3 py-1.5 text-xs shadow-sm">
              {geoMessage}
            </div>
          )}
        </div>
      </div>

      {/* 3. Simplified Bottom Action Bar over Map */}
      <div className="absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] sm:bottom-4 inset-x-2.5 sm:inset-x-6 z-20 pointer-events-none">
        <div className="max-w-3xl mx-auto pointer-events-auto bg-white/95 backdrop-blur border border-slate-200 rounded-2xl shadow-xl px-4 py-3.5 sm:px-5 sm:py-4 space-y-3">
          {dropoffPoint.userSet ? (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg sm:text-xl font-bold font-mono text-slate-900 tabular-nums">
                      {quote.priceSar} {CURRENCY_LABEL}
                    </span>
                    {appliedPromo && promoDiscountAmount > 0 && basePriceSar && (
                      <span className="text-xs line-through text-slate-400 font-mono tabular-nums">
                        {basePriceSar} {CURRENCY_LABEL}
                      </span>
                    )}
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs text-slate-600 tabular-nums">
                      {quote.estimatedMinutes} دقيقة ({quote.distanceKm} كم)
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 truncate">
                    إلى <strong className="text-slate-900">{dropoffPoint.name}</strong>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onRequestDelivery}
                  className="min-h-[44px] w-full sm:w-auto px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors shadow-sm shrink-0"
                >
                  <span>إكمال الطلب</span>
                  <ArrowLeft className="w-4 h-4 shrink-0" />
                </button>
              </div>

              {/* Promo code right below the price after destination is selected */}
              {onChangePromoInput && onApplyPromo && onClearPromo && (
                <div className="pt-2.5 border-t border-slate-100 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1 min-w-0">
                      <Tag className="w-3.5 h-3.5 text-teal-700 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        dir="ltr"
                        maxLength={VALIDATION_LIMITS.promoCodeMax}
                        value={promoInput}
                        disabled={Boolean(appliedPromo)}
                        onChange={(e) => onChangePromoInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !appliedPromo) {
                            e.preventDefault();
                            onApplyPromo();
                          }
                        }}
                        placeholder="كود الخصم (اختياري)"
                        aria-label="كود الخصم"
                        className="w-full min-h-[38px] pr-8 pl-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white disabled:bg-slate-100 text-xs font-mono font-semibold text-right focus:outline-none focus:border-teal-700"
                      />
                    </div>
                    {appliedPromo ? (
                      <button
                        type="button"
                        onClick={onClearPromo}
                        className="min-h-[38px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>إزالة</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={checkingPromo || !promoInput.trim()}
                        onClick={onApplyPromo}
                        className="min-h-[38px] px-4 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-45 text-white text-xs font-semibold cursor-pointer shrink-0"
                      >
                        {checkingPromo ? '...' : 'تطبيق'}
                      </button>
                    )}
                  </div>
                  {promoError && (
                    <p className="text-[11px] text-rose-700 font-medium">
                      {promoError}
                    </p>
                  )}
                  {appliedPromo && promoDiscountAmount > 0 && (
                    <p className="text-[11px] text-emerald-800 font-semibold">
                      تم تطبيق الخصم ({appliedPromo.code}) — وفّرت {promoDiscountAmount} {CURRENCY_LABEL}
                    </p>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900">
                  أين تريد التوصيل؟
                </p>
                <p className="text-xs text-slate-500">
                  حدد الوجهة من البحث أو بالنقر على الخريطة ليظهر السعر وكود الخصم.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSearchTarget('dropoff');
                  setIsDropdownOpen(true);
                  searchInputRef.current?.focus();
                }}
                className="min-h-[44px] w-full sm:w-auto px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors shrink-0"
              >
                <Search className="w-4 h-4 shrink-0" />
                <span>تحديد الوجهة</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 4. Services Side Drawer (القائمة الجانبية للخدمات) */}
      {isServicesDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-start"
          dir="rtl"
          role="dialog"
          aria-modal="true"
          aria-label="القائمة الجانبية للخدمات"
        >
          <div
            onClick={() => setIsServicesDrawerOpen(false)}
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-[1px]"
          />
          <aside className="relative z-10 w-[min(88vw,20rem)] bg-white h-[100dvh] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-2xl flex flex-col overflow-hidden">
            <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-teal-400">
                  مرسال · نواكشوط
                </p>
                <h2 className="text-base font-bold">قائمة الخدمات</h2>
              </div>
              <button
                type="button"
                onClick={() => setIsServicesDrawerOpen(false)}
                aria-label="إغلاق قائمة الخدمات"
                className="min-h-[40px] min-w-[40px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-6">
              {/* Delivery Services */}
              <div>
                <p className="text-xs font-bold text-slate-500 mb-2.5 px-1">
                  خدمات التوصيل المتاحة
                </p>
                <div className="space-y-2">
                  {SERVICE_OPTIONS.map((service) => {
                    const active = serviceType === service.id;
                    const Icon = getServiceIcon(service.id);
                    return (
                      <button
                        key={service.id}
                        type="button"
                        onClick={() => {
                          onSelectServiceType(service.id);
                          setIsServicesDrawerOpen(false);
                        }}
                        className={`w-full text-right p-3.5 rounded-xl border transition-colors cursor-pointer ${
                          active
                            ? 'border-teal-700 bg-teal-50/80 text-slate-900'
                            : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="inline-flex items-center gap-2 text-sm font-bold">
                            <Icon
                              className={`w-4 h-4 shrink-0 ${
                                active ? 'text-teal-700' : 'text-slate-500'
                              }`}
                            />
                            <span>{service.label}</span>
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-teal-800 tabular-nums">
                            {active && <Check className="w-3.5 h-3.5" />}
                            <span>
                              من {service.baseFee} {CURRENCY_LABEL}
                            </span>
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

              {/* Quick Customer Sections */}
              <div className="pt-4 border-t border-slate-200">
                <p className="text-xs font-bold text-slate-500 mb-2.5 px-1">
                  أقسام الزبون
                </p>
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIsServicesDrawerOpen(false);
                      onRequestDelivery();
                    }}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-800 flex items-center justify-between cursor-pointer"
                  >
                    <span>إكمال تفاصيل الطلب</span>
                    <ChevronLeft className="w-4 h-4 text-slate-400" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsServicesDrawerOpen(false);
                      onJumpToTracking();
                    }}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-800 flex items-center justify-between cursor-pointer"
                  >
                    <span>التتبع المباشر للشحنة</span>
                    <ChevronLeft className="w-4 h-4 text-slate-400" />
                  </button>
                  {onOpenCaptain && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsServicesDrawerOpen(false);
                        onOpenCaptain();
                      }}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-sm font-semibold text-slate-800 flex items-center justify-between cursor-pointer"
                    >
                      <span>بوابة الكابتن والمندوب</span>
                      <ChevronLeft className="w-4 h-4 text-slate-400" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-slate-200 bg-slate-50">
              <button
                type="button"
                onClick={() => {
                  setIsServicesDrawerOpen(false);
                  onRequestDelivery();
                }}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>طلب خدمة {activeServiceMeta.label} الآن</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
            </div>
          </aside>
        </div>
      )}
    </section>
  );
}
