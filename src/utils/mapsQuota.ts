import { useEffect, useState } from 'react';

export const GMP_QUOTA_EVENT = 'gmp-quota-exceeded';

let quotaExceededLatched = false;
let monitorInstalled = false;

export function getMapsQuotaExceeded(): boolean {
  return quotaExceededLatched;
}

export function isMapsQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err ?? '');
  return (
    msg.includes('OverQuotaMapError') ||
    msg.includes('QuotaExceededError') ||
    msg.includes('BillingNotEnabledMapError') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('429')
  );
}

function isMapsConsoleQuotaMessage(msg: string): boolean {
  return (
    msg.includes('OverQuotaMapError') ||
    msg.includes('QuotaExceededError') ||
    msg.includes('BillingNotEnabledMapError') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT')
  );
}

export function triggerMapsQuotaExceeded(): void {
  if (quotaExceededLatched) return;
  quotaExceededLatched = true;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(GMP_QUOTA_EVENT));
  }
}

export function checkAndTriggerMapsQuotaError(err: unknown): boolean {
  if (isMapsQuotaError(err)) {
    triggerMapsQuotaExceeded();
    return true;
  }
  return false;
}

/**
 * Installs early global quota/auth failure listeners at module root before React renders.
 * Captures `window.gm_authFailure`, `OverQuotaMapError` / `QuotaExceededError` /
 * `BillingNotEnabledMapError` emitted to console.error, window errors, and unhandled rejections.
 */
export function installMapsQuotaDefense(): void {
  if (monitorInstalled || typeof window === 'undefined') return;
  monitorInstalled = true;

  const win = window as unknown as {
    gm_authFailure?: () => void;
    __origGmAuthFailure?: () => void;
  };
  const prevAuthFailure = win.gm_authFailure;
  win.gm_authFailure = () => {
    if (typeof prevAuthFailure === 'function') {
      try {
        prevAuthFailure();
      } catch {
        // Ignore downstream hook errors
      }
    }
    triggerMapsQuotaExceeded();
  };

  const origError = console.error;
  console.error = (...args: unknown[]) => {
    origError.apply(console, args);
    const msg = args
      .map((a) => (a instanceof Error ? `${a.name} ${a.message}` : String(a ?? '')))
      .join(' ');
    if (isMapsConsoleQuotaMessage(msg)) {
      triggerMapsQuotaExceeded();
    }
  };

  window.addEventListener('error', (event) => {
    const msg = `${event.message ?? ''} ${
      event.error instanceof Error ? `${event.error.name} ${event.error.message}` : ''
    }`;
    if (isMapsConsoleQuotaMessage(msg)) {
      triggerMapsQuotaExceeded();
    }
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const msg =
      reason instanceof Error
        ? `${reason.name} ${reason.message}`
        : String(reason ?? '');
    if (isMapsConsoleQuotaMessage(msg)) {
      triggerMapsQuotaExceeded();
    }
  });
}

/**
 * React hook that initializes synchronously from the latched flag and subscribes
 * to future `gmp-quota-exceeded` events so even newly mounted views (e.g. Captain/Admin)
 * immediately know quota was exceeded.
 */
export function useMapsQuotaExceeded(): boolean {
  const [exceeded, setExceeded] = useState<boolean>(() => quotaExceededLatched);

  useEffect(() => {
    if (quotaExceededLatched) {
      setExceeded(true);
    }
    const onQuotaExceeded = () => setExceeded(true);
    window.addEventListener(GMP_QUOTA_EVENT, onQuotaExceeded);
    return () => window.removeEventListener(GMP_QUOTA_EVENT, onQuotaExceeded);
  }, []);

  return exceeded;
}
