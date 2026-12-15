import { isTooLate, isValidValue } from './services/rules.ts';
import { addToWindow, averageOf, windowStartOf, type WindowStats } from './services/windows.ts';
import type { Config, Reading, WindowSummary } from './types.ts';

/** What `summarize` tracks for one device while it reads the input. */
type DeviceState = {
  /** Every `seq` that has arrived, including those of dropped readings. */
  seenSeqs: Set<number>;
  /** Newest accepted `ts`, or undefined until a reading is accepted. */
  newestTs: number | undefined;
  /** Totals per window, keyed by window start. */
  windows: Map<number, WindowStats>;
};

/**
 * Tier 1. Clean `readings` (given in arrival order) and summarize each
 * device's accepted readings per window. See "Rules" in the README.
 *
 * For each reading: drop it if it is a duplicate, invalid or too late; otherwise add it to its
 * window and update the device's newest `ts`. Then return the windows, sorted.
 */
export function summarize(readings: Reading[], config: Config): WindowSummary[] {
  const devices = new Map<string, DeviceState>();

  for (const { deviceId, ts, seq, value } of readings) {
    let device = devices.get(deviceId);

    if (device === undefined) {
      device = { seenSeqs: new Set(), newestTs: undefined, windows: new Map() };
      devices.set(deviceId, device);
    }

    if (isSeqSeenForDevice(device.seenSeqs, seq)) {
      continue;
    }

    // Record the seq before the other checks: a resend of a dropped reading is still a duplicate.
    device.seenSeqs.add(seq);

    // isValidValue also rejects null; the explicit check is what narrows the type.
    if (value === null || !isValidValue(value, config.validRange)) {
      continue;
    }

    if (isTooLate(ts, device.newestTs, config.maxLatenessMs)) {
      continue;
    }

    addToWindow(device.windows, windowStartOf(ts, config.windowMs), value);
    device.newestTs = Math.max(device.newestTs ?? ts, ts);
  }

  return toSortedSummaries(devices);
}

/**
 * Turn the totals into the output: build one summary per device and window, computing the
 * average, then sort them with `compareSummaries`.
 */
function toSortedSummaries(devices: Map<string, DeviceState>): WindowSummary[] {
  const summaries: WindowSummary[] = [];

  for (const [deviceId, { windows }] of devices) {
    for (const [windowStart, stats] of windows) {
      const { count, min, max } = stats;
      summaries.push({ deviceId, windowStart, count, min, max, avg: averageOf(stats) });
    }
  }

  return summaries.sort(compareSummaries);
}

/** Orders by `deviceId` (plain string comparison), then by `windowStart`. */
function compareSummaries(a: WindowSummary, b: WindowSummary): number {
  if (a.deviceId !== b.deviceId) {
    return a.deviceId < b.deviceId ? -1 : 1;
  }

  return a.windowStart - b.windowStart;
}

/** Whether `seq` has already arrived from the device that `deviceSeenSeqs` belongs to. */
export function isSeqSeenForDevice(deviceSeenSeqs: ReadonlySet<number>, seq: number): boolean {
  return deviceSeenSeqs.has(seq);
}
