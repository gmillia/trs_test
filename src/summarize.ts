import { ingestReadings } from './services/ingestReadings.ts';
import { addToWindow, averageOf, windowStartOf, type WindowStats } from './services/windows.ts';
import type { Config, Reading, WindowSummary } from './types.ts';

/** Totals per window, keyed by window start. */
type DeviceWindows = Map<number, WindowStats>;

/**
 * Tier 1. Clean `readings` (given in arrival order) and summarize each
 * device's accepted readings per window. See "Rules" in the README.
 *
 * Keep only the accepted readings, add each one to its device's window, then return the
 * windows, sorted.
 */
export function summarize(readings: Reading[], config: Config): WindowSummary[] {
  const ingestedReadings = ingestReadings(readings, config);
  const devices = new Map<string, DeviceWindows>();

  for (const { deviceId, ts, value } of ingestedReadings) {
    let windows = devices.get(deviceId);

    if (windows === undefined) {
      windows = new Map();
      devices.set(deviceId, windows);
    }

    addToWindow(windows, windowStartOf(ts, config.windowMs), value);
  }

  return toSortedSummaries(devices);
}

/**
 * Turn the totals into the output: build one summary per device and window, computing the
 * average, then sort them with `compareSummaries`.
 */
function toSortedSummaries(devices: Map<string, DeviceWindows>): WindowSummary[] {
  const summaries: WindowSummary[] = [];

  for (const [deviceId, windows] of devices) {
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
