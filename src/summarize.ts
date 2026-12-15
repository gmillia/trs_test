import { ingestReadings } from './services/ingestReadings.ts';
import {
  addToWindow,
  toWindowSummary,
  windowStartOf,
  type DeviceWindows,
  type WindowStats,
} from './services/windows.ts';
import type { Config, Reading, WindowSummary } from './types.ts';

/** The windows of every device, keyed by `deviceId`. */
type WindowsByDevice = Map<string, DeviceWindows>;

/**
 * Tier 1. Clean `readings` (given in arrival order) and summarize each
 * device's accepted readings per window. See "Rules" in the README.
 *
 * Keep only the accepted readings, add each one to its device's window, then return the
 * windows, sorted.
 */
export function summarize(readings: Reading[], config: Config): WindowSummary[] {
  const ingestedReadings = ingestReadings(readings, config);
  const windowsByDevice: WindowsByDevice = new Map<string, DeviceWindows>();

  for (const { deviceId, ts, value } of ingestedReadings) {
    let windows = windowsByDevice.get(deviceId);

    if (windows === undefined) {
      windows = new Map<number, WindowStats>();
      windowsByDevice.set(deviceId, windows);
    }

    addToWindow(windows, windowStartOf(ts, config.windowMs), value);
  }

  return toSortedSummaries(windowsByDevice);
}

/**
 * Turn the totals into the output: build one summary per device and window, then sort them with
 * `compareSummaries`.
 */
function toSortedSummaries(windowsByDevice: WindowsByDevice): WindowSummary[] {
  const summaries: WindowSummary[] = [];

  for (const [deviceId, windows] of windowsByDevice) {
    for (const [windowStart, stats] of windows) {
      summaries.push(toWindowSummary(deviceId, windowStart, stats));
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
