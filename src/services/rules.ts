import type { Config, Reading } from '../types.ts';

/** Whether `value` is a finite number within `validRange` (bounds inclusive). */
export function isValidValue(value: Reading['value'], validRange: Config['validRange']): boolean {
  return value !== null && Number.isFinite(value) && value >= validRange.min && value <= validRange.max;
}

/**
 * Whether `ts` is more than `maxLatenessMs` behind `newestTs`, the newest `ts` already
 * accepted for the same device (undefined if there is none yet).
 */
export function isTooLate(ts: number, newestTs: number | undefined, maxLatenessMs: number): boolean {
  return newestTs !== undefined && newestTs - ts > maxLatenessMs;
}
