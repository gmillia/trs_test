/** Running totals for the accepted values in one window. */
export type WindowStats = {
  count: number;
  min: number;
  max: number;
  sum: number;
};

/** Start of the tumbling window that `ts` belongs to, in ms. */
export function windowStartOf(ts: number, windowMs: number): number {
  return Math.floor(ts / windowMs) * windowMs;
}

/** Adds `value` to the window at `windowStart`, creating the window if needed. Updates `windows` in place. */
export function addToWindow(windows: Map<number, WindowStats>, windowStart: number, value: number): void {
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
export function averageOf({ sum, count }: WindowStats): number {
  return sum / count;
}
