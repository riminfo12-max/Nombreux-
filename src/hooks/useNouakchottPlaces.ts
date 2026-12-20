import { useCallback, useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { NOUAKCHOTT_CENTER } from '../data/catalog';
import type { CityLocation } from '../types';
import {
  checkAndTriggerMapsQuotaError,
  getMapsQuotaExceeded,
  useMapsQuotaExceeded,
} from '../utils/mapsQuota';

function serializeLatLngVal(
  pt: google.maps.LatLng | google.maps.LatLngLiteral | null | undefined
): string {
  if (!pt) return '';
  const lat = typeof pt.lat === 'function' ? pt.lat() : pt.lat;
  const lng = typeof pt.lng === 'function' ? pt.lng() : pt.lng;
  return `${lat},${lng}`;
}

function serializeAutocompleteOptions(
  opts: Partial<google.maps.places.AutocompleteRequest>
): string {
  let biasKey = '';
  const b = opts.locationBias;
  if (b) {
    if (typeof b === 'string') {
      biasKey = b;
    } else if ('radius' in b && b.center) {
      biasKey = `c:${serializeLatLngVal(b.center)}:${b.radius}`;
    } else if ('lat' in b) {
      biasKey = `p:${serializeLatLngVal(b)}`;
    }
  }
  return [
    opts.language ?? '',
    opts.region ?? '',
    opts.includedRegionCodes?.join(',') ?? '',
    biasKey,
  ].join('|');
}

export function useAutocompleteSuggestions(
  inputString: string,
  requestOptions: Partial<google.maps.places.AutocompleteRequest> = {}
) {
  const placesLib = useMapsLibrary('places');

  const sessionTokenRef =
    useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const requestOptionsRef = useRef(requestOptions);

  useEffect(() => {
    requestOptionsRef.current = requestOptions;
  });

  const [suggestions, setSuggestions] = useState<
    google.maps.places.AutocompleteSuggestion[]
  >([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const trimmed = inputString.trim();
  const optionsKey = serializeAutocompleteOptions(requestOptions);

  useEffect(() => {
    if (!placesLib) return;

    if (trimmed.length < 2 || getMapsQuotaExceeded()) {
      lastFetchedKeyRef.current = null;
      setSuggestions((prev) => (prev.length > 0 ? [] : prev));
      setError(null);
      setIsLoading(false);
      return;
    }

    const requestKey = `${trimmed}::${optionsKey}::${retryCount}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    let completed = false;

    const timerId = window.setTimeout(() => {
      if (cancelled || getMapsQuotaExceeded()) return;
      lastFetchedKeyRef.current = requestKey;

      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }

      const request: google.maps.places.AutocompleteRequest = {
        ...requestOptionsRef.current,
        input: trimmed,
        sessionToken: sessionTokenRef.current,
      };

      setIsLoading(true);
      setError(null);

      AutocompleteSuggestion.fetchAutocompleteSuggestions(request)
        .then((res) => {
          if (cancelled) return;
          completed = true;
          setSuggestions(res.suggestions);
          setIsLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          completed = true;
          setSuggestions([]);
          setIsLoading(false);
          checkAndTriggerMapsQuotaError(err);
          setError(err instanceof Error ? err : new Error(String(err)));
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      if (!completed) {
        if (lastFetchedKeyRef.current === requestKey) {
          lastFetchedKeyRef.current = null;
        }
        setIsLoading(false);
      }
    };
  }, [placesLib, trimmed, optionsKey, retryCount]);

  const retry = useCallback(() => {
    lastFetchedKeyRef.current = null;
    setError(null);
    setRetryCount((c) => c + 1);
  }, []);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    lastFetchedKeyRef.current = null;
    setError(null);
    setSuggestions([]);
    setIsLoading(false);
  }, []);

  return {
    suggestions,
    isLoading,
    error,
    retry,
    resetSession,
  };
}

// Module-level session deduplication so mounting multiple components never repeats Place.searchByText
let sharedNouakchottPlaces: CityLocation[] | null = null;
let sharedNouakchottPromise: Promise<CityLocation[]> | null = null;
let sharedNouakchottFailed = false;

/**
 * Fetches verified Nouakchott neighborhoods/landmarks once per session from Places API (New)
 * using Place.searchByText so coordinates always come from Google Maps Platform.
 */
export function useNouakchottPlaces() {
  const placesLib = useMapsLibrary('places');
  const quotaExceeded = useMapsQuotaExceeded();
  const [places, setPlaces] = useState<CityLocation[]>(
    () => sharedNouakchottPlaces ?? []
  );
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (sharedNouakchottPlaces) {
      setPlaces(sharedNouakchottPlaces);
      setIsLoading(false);
      return;
    }
    if (quotaExceeded || getMapsQuotaExceeded()) {
      setIsLoading(false);
      return;
    }
    if (!placesLib || sharedNouakchottFailed) {
      return;
    }

    let cancelled = false;
    setIsLoading(true);

    if (!sharedNouakchottPromise) {
      sharedNouakchottPromise = placesLib.Place.searchByText({
        textQuery: 'أحياء ومقاطعات نواكشوط موريتانيا',
        fields: ['displayName', 'formattedAddress', 'location'],
        locationBias: {
          center: NOUAKCHOTT_CENTER,
          radius: 22000,
        },
        language: 'ar',
        region: 'MR',
        maxResultCount: 8,
      })
        .then(({ places: found }) => {
          const mapped: CityLocation[] = (found ?? [])
            .filter((p) => p.location != null)
            .map((p, idx) => {
              const loc = p.location!;
              const lat =
                typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
              const lng =
                typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
              const title =
                p.displayName || p.formattedAddress || `موقع نواكشوط ${idx + 1}`;
              return {
                id: p.id || `nkc_place_${idx}`,
                name: p.formattedAddress ? `${title} — ${p.formattedAddress}` : title,
                district: title,
                lat,
                lng,
              };
            });
          sharedNouakchottPlaces = mapped;
          sharedNouakchottPromise = null;
          return mapped;
        })
        .catch((err: unknown) => {
          sharedNouakchottFailed = true;
          sharedNouakchottPromise = null;
          checkAndTriggerMapsQuotaError(err);
          throw err;
        });
    }

    sharedNouakchottPromise
      .then((mapped) => {
        if (cancelled) return;
        setPlaces(mapped);
        setIsLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [placesLib, quotaExceeded]);

  return { places, isLoading };
}
