import React, { useCallback, useMemo, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { MapPin, RefreshCw, Search } from 'lucide-react';
import { NOUAKCHOTT_CENTER } from '../data/catalog';
import { useAutocompleteSuggestions } from '../hooks/useNouakchottPlaces';
import {
  checkAndTriggerMapsQuotaError,
  useMapsQuotaExceeded,
} from '../utils/mapsQuota';
import type { CityLocation } from '../types';

interface NouakchottPlaceInputProps {
  id: string;
  label: string;
  valueLabel: string;
  placeholder: string;
  suggestedPlaces: CityLocation[];
  onSelectLocation: (loc: { name: string; lat: number; lng: number }) => void;
}

export function NouakchottPlaceInput({
  id,
  label,
  valueLabel,
  placeholder,
  suggestedPlaces,
  onSelectLocation,
}: NouakchottPlaceInputProps) {
  const placesLib = useMapsLibrary('places');
  const quotaExceeded = useMapsQuotaExceeded();
  const [queryText, setQueryText] = useState('');
  const [isOpen, setIsOpen] = useState(false);

  const autocompleteOptions = useMemo<Partial<google.maps.places.AutocompleteRequest>>(
    () => ({
      includedRegionCodes: ['mr'],
      language: 'ar',
      region: 'MR',
      locationBias: {
        center: NOUAKCHOTT_CENTER,
        radius: 25000,
      },
    }),
    []
  );

  const { suggestions, isLoading, error, retry, resetSession } =
    useAutocompleteSuggestions(queryText, autocompleteOptions);

  const handleSuggestionSelect = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      const place = suggestion.placePrediction.toPlace();
      try {
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location'],
        });
        if (place.location) {
          const lat =
            typeof place.location.lat === 'function'
              ? place.location.lat()
              : Number(place.location.lat);
          const lng =
            typeof place.location.lng === 'function'
              ? place.location.lng()
              : Number(place.location.lng);
          const display =
            place.displayName ||
            place.formattedAddress ||
            suggestion.placePrediction.text.text;
          onSelectLocation({
            name: place.formattedAddress ? `${display} — ${place.formattedAddress}` : display,
            lat,
            lng,
          });
          setQueryText('');
          setIsOpen(false);
          resetSession();
        }
      } catch (err: unknown) {
        checkAndTriggerMapsQuotaError(err);
        console.error('Place fetchFields failed:', err);
      }
    },
    [placesLib, onSelectLocation, resetSession]
  );

  return (
    <div className="space-y-2 relative">
      <label htmlFor={id} className="block text-sm font-semibold text-slate-900">
        {label}
      </label>

      {/* Current Selected Address Readout */}
      <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-800">
        <MapPin className="w-3.5 h-3.5 text-teal-700 shrink-0" />
        <span className="truncate font-medium">{valueLabel}</span>
      </div>

      {/* Places Autocomplete Search Box */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          id={id}
          type="text"
          value={queryText}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQueryText(e.target.value);
            setIsOpen(true);
          }}
          placeholder={placeholder}
          className="w-full pr-9 pl-3 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700"
        />

        {isOpen && (queryText.trim().length >= 2 || error) && (
          <div className="absolute z-30 inset-x-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-60 overflow-y-auto">
            {isLoading && (
              <p className="px-3.5 py-2.5 text-xs text-slate-500">
                جاري البحث في خريطة نواكشوط...
              </p>
            )}
            {(error || quotaExceeded) && (
              <div className="px-3.5 py-2.5 text-xs text-amber-800 bg-amber-50 flex flex-wrap items-center justify-between gap-2">
                <span>تعذر جلب الاقتراحات التلقائية حالياً.</span>
                <div className="flex items-center gap-2">
                  {queryText.trim().length >= 2 && (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectLocation({
                          name: queryText.trim(),
                          lat: NOUAKCHOTT_CENTER.lat,
                          lng: NOUAKCHOTT_CENTER.lng,
                        });
                        setQueryText('');
                        setIsOpen(false);
                      }}
                      className="px-2 py-1 rounded bg-amber-800 text-white font-semibold cursor-pointer"
                    >
                      اعتماد «{queryText.trim()}»
                    </button>
                  )}
                  {!quotaExceeded && (
                    <button
                      type="button"
                      onClick={retry}
                      className="inline-flex items-center gap-1 font-semibold underline cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>إعادة المحاولة</span>
                    </button>
                  )}
                </div>
              </div>
            )}
            {!isLoading && !error && !quotaExceeded && suggestions.length === 0 && (
              <div className="px-3.5 py-2.5 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
                <span>
                  لا توجد نتائج مطابقة، جرب كتابة اسم مقاطعة في نواكشوط أو اعتمد النص المدخل.
                </span>
                {queryText.trim().length >= 2 && (
                  <button
                    type="button"
                    onClick={() => {
                      onSelectLocation({
                        name: queryText.trim(),
                        lat: NOUAKCHOTT_CENTER.lat,
                        lng: NOUAKCHOTT_CENTER.lng,
                      });
                      setQueryText('');
                      setIsOpen(false);
                    }}
                    className="px-2 py-1 rounded bg-slate-900 text-white font-semibold cursor-pointer"
                  >
                    اعتماد النص
                  </button>
                )}
              </div>
            )}
            {suggestions.map((suggestion) => {
              const pred = suggestion.placePrediction;
              if (!pred) return null;
              return (
                <button
                  key={pred.placeId || pred.text.text}
                  type="button"
                  onClick={() => void handleSuggestionSelect(suggestion)}
                  className="w-full text-right px-3.5 py-2.5 text-xs text-slate-800 hover:bg-teal-50/70 border-b border-slate-100 last:border-b-0 flex items-center gap-2 cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                  <span className="truncate">{pred.text.text}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Live Google Places Quick-Select Buttons for Nouakchott */}
      {suggestedPlaces.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {suggestedPlaces.slice(0, 5).map((loc) => (
            <button
              key={loc.id}
              type="button"
              onClick={() => {
                onSelectLocation({ name: loc.name, lat: loc.lat, lng: loc.lng });
                setIsOpen(false);
              }}
              className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:border-teal-700 hover:text-teal-800 transition-colors cursor-pointer"
            >
              {loc.district}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
