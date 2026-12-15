import type { Config, Reading } from './types.ts';

/** Whether `value` is a finite number within `validRange` (bounds inclusive). */
export function isValidValue(value: Reading['value'], validRange: Config['validRange']): boolean {
  return value !== null && Number.isFinite(value) && value >= validRange.min && value <= validRange.max;
}
