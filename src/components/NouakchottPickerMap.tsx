import React, { useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
  type MapMouseEvent,
} from '@vis.gl/react-google-maps';
import { MapPin, Truck } from 'lucide-react';
import { NOUAKCHOTT_CENTER } from '../data/catalog';
import { useMapsQuotaExceeded } from '../utils/mapsQuota';

interface LatLngPoint {
  lat: number;
  lng: number;
}

interface NouakchottPickerMapProps {
  pickup: LatLngPoint;
  dropoff: LatLngPoint;
  onPickPickup: (pt: LatLngPoint) => void;
  onPickDropoff: (pt: LatLngPoint) => void;
}

export function NouakchottPickerMap({
  pickup,
  dropoff,
  onPickPickup,
  onPickDropoff,
}: NouakchottPickerMapProps) {
  const apiStatus = useApiLoadingStatus();
  const quotaExceeded = useMapsQuotaExceeded();
  const [pickTarget, setPickTarget] = useState<'pickup' | 'dropoff'>('dropoff');

  const handleMapClick = (ev: MapMouseEvent) => {
    const ll = ev.detail.latLng;
    if (!ll) return;
    const pt = { lat: ll.lat, lng: ll.lng };
    if (pickTarget === 'pickup') {
      onPickPickup(pt);
    } else {
      onPickDropoff(pt);
    }
  };

  const mapFailed =
    quotaExceeded ||
    apiStatus === APILoadingStatus.FAILED ||
    apiStatus === APILoadingStatus.AUTH_FAILURE;

  return (
    <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-slate-900">
            خريطة نواكشوط التفاعلية
          </p>
          <p className="text-xs text-slate-600">
            اختر الوضع ثم انقر على الخريطة لتحديد الموقع بدقة داخل نواكشوط
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
          <button
            type="button"
            onClick={() => setPickTarget('pickup')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              pickTarget === 'pickup'
                ? 'bg-teal-700 text-white'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>تحديد الاستلام</span>
          </button>
          <button
            type="button"
            onClick={() => setPickTarget('dropoff')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              pickTarget === 'dropoff'
                ? 'bg-slate-900 text-white'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            <span>تحديد التسليم</span>
          </button>
        </div>
      </div>

      <div className="w-full h-[290px] sm:h-[330px] bg-slate-100">
        {mapFailed ? (
          <div className="h-full flex items-center justify-center p-6 text-xs text-slate-600 text-center">
            تعذر تحميل خريطة نواكشوط التفاعلية. يمكنك إدخال أسماء الأحياء في الحقول أعلاه.
          </div>
        ) : (
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={NOUAKCHOTT_CENTER}
            defaultZoom={12}
            gestureHandling="greedy"
            mapTypeControl={false}
            streetViewControl={false}
            onClick={handleMapClick}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            style={{ width: '100%', height: '100%' }}
          >
            <AdvancedMarker position={pickup} title="نقطة الاستلام">
              <Pin
                background="#0F766E"
                borderColor="#115E59"
                glyphColor="#FFFFFF"
                scale={1}
              />
            </AdvancedMarker>
            <AdvancedMarker position={dropoff} title="نقطة التسليم">
              <Pin
                background="#0F172A"
                borderColor="#020617"
                glyphColor="#FFFFFF"
                scale={1}
              />
            </AdvancedMarker>
          </GoogleMap>
        )}
      </div>
    </div>
  );
}
