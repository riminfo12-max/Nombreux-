import type { Courier, VehicleType } from '../types';

export const CAPTAIN_CODE_REGEX = /^[VM]\d{4}$/;

/**
 * Prefix rule:
 * - 'M' for motorcycles
 * - 'V' for cars (sedan) and vans
 */
export function getCaptainCodePrefix(vehicleType: VehicleType): 'V' | 'M' {
  return vehicleType === 'motorcycle' ? 'M' : 'V';
}

/**
 * Converts Arabic-Indic (٠-٩) and Eastern Arabic-Indic (۰-۹) digits to ASCII 0-9,
 * uppercases the letter prefix, and strips spaces/hyphens.
 */
export function normalizeCaptainCode(raw: string): string {
  const asciiDigits = raw
    .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0));
  return asciiDigits.replace(/[\s\-_]+/g, '').toUpperCase();
}

export function isValidCaptainCode(code: string | undefined | null): code is string {
  if (!code) return false;
  return CAPTAIN_CODE_REGEX.test(code.trim().toUpperCase());
}

function hashStringToNumber(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Generates a stable, predictable Vxxxx/Mxxxx identifier for legacy courier records
 * that do not yet have `captainCode` stored in Firestore.
 */
export function deriveDeterministicCaptainCode(
  courierId: string,
  vehicleType: VehicleType
): string {
  const prefix = getCaptainCodePrefix(vehicleType);
  const num = 1000 + (hashStringToNumber(courierId) % 9000);
  return `${prefix}${num}`;
}

/**
 * Returns the captain's effective code: the persisted `captainCode` if valid,
 * otherwise a deterministic fallback matching the courier's vehicle category.
 */
export function getEffectiveCaptainCode(
  courier: Pick<Courier, 'id' | 'vehicleType' | 'captainCode'>
): string {
  if (courier.captainCode) {
    const normalized = normalizeCaptainCode(courier.captainCode);
    if (isValidCaptainCode(normalized)) {
      return normalized;
    }
  }
  return deriveDeterministicCaptainCode(courier.id, courier.vehicleType);
}

/**
 * Generates a unique random Vxxxx/Mxxxx code not present in `existingCodes`.
 */
export function generateUniqueCaptainCode(
  vehicleType: VehicleType,
  existingCodes: Iterable<string>
): string {
  const prefix = getCaptainCodePrefix(vehicleType);
  const used = new Set<string>();
  for (const c of existingCodes) {
    const norm = normalizeCaptainCode(c);
    if (norm) used.add(norm);
  }

  for (let attempt = 0; attempt < 200; attempt += 1) {
    const num = 1000 + Math.floor(Math.random() * 9000);
    const candidate = `${prefix}${num}`;
    if (!used.has(candidate)) return candidate;
  }

  for (let num = 1000; num <= 9999; num += 1) {
    const candidate = `${prefix}${num}`;
    if (!used.has(candidate)) return candidate;
  }

  return `${prefix}${String(Date.now()).slice(-4)}`;
}

/**
 * Looks up a courier by captain code (case-insensitive, supports Arabic digits).
 */
export function findCourierByCaptainCode<
  T extends Pick<Courier, 'id' | 'vehicleType' | 'captainCode'>
>(couriers: T[], rawInput: string): T | null {
  const normalized = normalizeCaptainCode(rawInput);
  if (!normalized) return null;

  for (const c of couriers) {
    if (c.captainCode && normalizeCaptainCode(c.captainCode) === normalized) {
      return c;
    }
  }
  for (const c of couriers) {
    if (getEffectiveCaptainCode(c) === normalized) {
      return c;
    }
  }
  return null;
}

export function buildCaptainCodeMap(
  couriers: Array<Pick<Courier, 'id' | 'vehicleType' | 'captainCode'>>
): Record<string, string> {
  const map: Record<string, string> = {};
  for (const c of couriers) {
    map[c.id] = getEffectiveCaptainCode(c);
  }
  return map;
}
