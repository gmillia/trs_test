import { ingestReadings, type AcceptedReading } from './services/ingestReadings.ts';
import type { Config, Gap, Reading } from './types.ts';

/** Each device's accepted timestamps, keyed by `deviceId`. */
type TimestampsByDevice = Map<string, number[]>;

/**
 * Tier 2. Report every gap in each device's accepted readings.
 * See "Tier 2" in the README.
 *
 * Keep only the accepted readings, group their timestamps by device, find each device's gaps,
 * then return them all, sorted.
 */
export function detectGaps(readings: Reading[], config: Config): Gap[] {
  const ingestedReadings = ingestReadings(readings, config);
  const timestampsByDevice = groupTimestampsByDevice(ingestedReadings);
  const gaps = findAllGaps(timestampsByDevice, config.gapMs);

  return gaps.sort(compareGaps);
}

/** Collects the timestamps of each device, in arrival order. */
function groupTimestampsByDevice(readings: AcceptedReading[]): TimestampsByDevice {
  const timestampsByDevice: TimestampsByDevice = new Map<string, number[]>();

  for (const { deviceId, ts } of readings) {
    let timestamps = timestampsByDevice.get(deviceId);

    if (timestamps === undefined) {
      timestamps = [];
      timestampsByDevice.set(deviceId, timestamps);
    }

    timestamps.push(ts);
  }

  return timestampsByDevice;
}

/** The gaps of every device in one list, not sorted across devices. */
function findAllGaps(timestampsByDevice: TimestampsByDevice, gapMs: number): Gap[] {
  const gaps: Gap[] = [];

  for (const [deviceId, timestamps] of timestampsByDevice) {
    const deviceGaps = findDeviceGaps(deviceId, timestamps, gapMs);

    for (const gap of deviceGaps) {
      gaps.push(gap);
    }
  }

  return gaps;
}

/** Orders by `deviceId` (plain string comparison), then by `start`. */
function compareGaps(a: Gap, b: Gap): number {
  if (a.deviceId !== b.deviceId) {
    return a.deviceId < b.deviceId ? -1 : 1;
  }

  return a.start - b.start;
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
