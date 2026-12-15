import type { Config, Reading } from '../types.ts';
import { isTooLate, isValidValue } from './rules.ts';

/** A reading that passed every drop rule, so its `value` is always a valid number. */
export type AcceptedReading = {
  deviceId: string;
  ts: number;
  value: number;
};

/** What `ingestReadings` tracks for one device while it reads the input. */
type DeviceState = {
  /** Every `seq` that has arrived, including those of dropped readings. */
  seenSeqs: Set<number>;
  /** Newest accepted `ts`, or undefined until a reading is accepted. */
  newestTs: number | undefined;
};

/**
 * The readings that are accepted under the "Rules" in the README, in arrival order.
 *
 * For each reading: drop it if it is a duplicate, invalid or too late; otherwise keep it and
 * update the device's newest `ts`.
 */
export function ingestReadings(readings: Reading[], config: Config): AcceptedReading[] {
  const devices = new Map<string, DeviceState>();
  const accepted: AcceptedReading[] = [];

  for (const { deviceId, ts, seq, value } of readings) {
    let device = devices.get(deviceId);

    if (device === undefined) {
      device = { seenSeqs: new Set(), newestTs: undefined };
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

    accepted.push({ deviceId, ts, value });
    device.newestTs = Math.max(device.newestTs ?? ts, ts);
  }

  return accepted;
}

/** Whether `seq` has already arrived from the device that `deviceSeenSeqs` belongs to. */
export function isSeqSeenForDevice(deviceSeenSeqs: ReadonlySet<number>, seq: number): boolean {
  return deviceSeenSeqs.has(seq);
}
