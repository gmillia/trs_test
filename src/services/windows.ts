import type { Config, WindowSummary } from '../types.ts';

/** Running totals for the accepted values in one window. */
export type WindowStats = {
  count: number;
  min: number;
  max: number;
  sum: number;
};

/** One device's totals per window, keyed by window start. */
export type DeviceWindows = Map<number, WindowStats>;

/** Start of the tumbling window that `ts` belongs to, in ms. */
export function windowStartOf(ts: number, windowMs: number): number {
  return Math.floor(ts / windowMs) * windowMs;
}

/** Adds `value` to the window at `windowStart`, creating the window if needed. Updates `windows` in place. */
export function addToWindow(windows: DeviceWindows, windowStart: number, value: number): void {
  const stats = windows.get(windowStart);

  if (stats === undefined) {
    windows.set(windowStart, { count: 1, min: value, max: value, sum: value });
    return;
  }

  stats.count += 1;
  stats.min = Math.min(stats.min, value);
  stats.max = Math.max(stats.max, value);
  stats.sum += value;
}

/** Average of the values in a window. Not rounded; rounding is left to whoever displays it. */
export function averageOf(sum: number, count: number): number {
  return sum / count;
}

/** The output for one window of one device, built from its totals. */
export function toWindowSummary(deviceId: string, windowStart: number, stats: WindowStats): WindowSummary {
  const { count, min, max, sum } = stats;

  return { deviceId, windowStart, count, min, max, avg: averageOf(sum, count) };
}

/**
 * Whether a window can no longer change: any new reading in it would be too late, because the
 * window ended at least `maxLatenessMs` before `newestTs`, the device's newest accepted `ts`.
 */
export function isWindowFinal(windowStart: number, newestTs: number, config: Config): boolean {
  const windowEnd = windowStart + config.windowMs;

  return windowEnd <= newestTs - config.maxLatenessMs;
}
