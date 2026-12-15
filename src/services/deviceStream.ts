import type { Config, Reading, WindowSummary } from '../types.ts';
import { isTooLate, isValidValue } from './rules.ts';
import { addSeqToRanges, forgetOldRanges, isSeqInRanges, type SeqRange } from './seqRanges.ts';
import {
  addToWindow,
  isWindowFinal,
  toWindowSummary,
  windowStartOf,
  type DeviceWindows,
  type WindowStats,
} from './windows.ts';

/** Everything the stream remembers about one device. Old entries are removed as `newestTs` advances. */
export type DeviceState = {
  /** Newest accepted `ts`, or undefined until a reading is accepted. */
  newestTs: number | undefined;
  /** Seqs that have arrived, including those of invalid readings. Only used to spot duplicates. */
  seqRanges: SeqRange[];
  /** Totals of the windows that can still change. */
  openWindows: DeviceWindows;
};

/** The state of a device that has not sent anything yet. */
export function createDeviceState(): DeviceState {
  return { newestTs: undefined, seqRanges: [], openWindows: new Map<number, WindowStats>() };
}

/**
 * Processes one reading of the device that `device` belongs to, updating `device` in place.
 * Returns the windows that just became final.
 *
 * Drop the reading if it is too late, a duplicate or invalid; otherwise add it to its window. If it
 * is the newest so far, forget what is no longer needed and return the final windows.
 */
export function pushDeviceReading(device: DeviceState, reading: Reading, config: Config): WindowSummary[] {
  const { deviceId, ts, seq, value } = reading;

  // Checked first, so its seq is not recorded: a resend has the same ts and would be too late as well.
  if (isTooLate(ts, device.newestTs, config.maxLatenessMs)) {
    return [];
  }

  if (isSeqInRanges(device.seqRanges, seq)) {
    return [];
  }

  // Record the seq before checking the value: a resend of an invalid reading is still a duplicate.
  addSeqToRanges(device.seqRanges, seq, ts);

  if (value === null || !isValidValue(value, config.validRange.min, config.validRange.max)) {
    return [];
  }

  addToWindow(device.openWindows, windowStartOf(ts, config.windowMs), value);

  if (device.newestTs !== undefined && ts <= device.newestTs) {
    return [];
  }

  device.newestTs = ts;
  device.seqRanges = forgetOldRanges(device.seqRanges, ts, config.maxLatenessMs);

  return takeFinalWindows(deviceId, device.openWindows, ts, config);
}

/** Removes the windows that can no longer change from `openWindows`, and returns their summaries. */
function takeFinalWindows(
  deviceId: string,
  openWindows: DeviceWindows,
  newestTs: number,
  config: Config,
): WindowSummary[] {
  const finalWindows: WindowSummary[] = [];

  for (const [windowStart, stats] of openWindows) {
    if (isWindowFinal(windowStart, newestTs, config)) {
      finalWindows.push(toWindowSummary(deviceId, windowStart, stats));
      openWindows.delete(windowStart);
    }
  }

  return finalWindows;
}
