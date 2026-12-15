import type { Config, Gap, Reading } from './types.ts';

/**
 * Tier 2. Report every gap in each device's accepted readings.
 * See "Tier 2" in the README.
 */
export function detectGaps(readings: Reading[], config: Config): Gap[] {
  throw new Error('not implemented');
}

/**
 * The gaps in one device's accepted `timestamps`, which can be in any order.
 *
 * Sort a copy of the timestamps, then report each neighbouring pair that is more than `gapMs` apart.
 */
export function findDeviceGaps(deviceId: string, timestamps: readonly number[], gapMs: number): Gap[] {
  const sortedTimestamps = [...timestamps].sort((a, b) => a - b);
  const gaps: Gap[] = [];

  for (let i = 1; i < sortedTimestamps.length; i++) {
    const start = sortedTimestamps[i - 1];
    const end = sortedTimestamps[i];

    if (end - start > gapMs) {
      gaps.push({ deviceId, start, end });
    }
  }

  return gaps;
}
