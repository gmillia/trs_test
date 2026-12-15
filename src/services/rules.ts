/** Whether `value` is a finite number from `min` to `max` (both inclusive). */
export function isValidValue(value: number, min: number, max: number): boolean {
  return Number.isFinite(value) && value >= min && value <= max;
}

/**
 * Whether `ts` is more than `maxLatenessMs` behind `newestTs`, the newest `ts` already
 * accepted for the same device (undefined if there is none yet).
 */
export function isTooLate(ts: number, newestTs: number | undefined, maxLatenessMs: number): boolean {
  return newestTs !== undefined && newestTs - ts > maxLatenessMs;
}
