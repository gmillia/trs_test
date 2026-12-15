import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDeviceState, pushDeviceReading, type DeviceState } from '../../src/services/deviceStream.ts';
import type { Config, Reading, WindowSummary } from '../../src/types.ts';

const config: Config = {
  windowMs: 60_000,
  maxLatenessMs: 5_000,
  gapMs: 10_000,
  validRange: { min: -40, max: 125 },
};

const r = (ts: number, value: number | null, seq: number): Reading => ({ deviceId: 'a', ts, seq, value });

/** Pushes `readings` into a new device. Returns its state and every window that came out. */
const pushAll = (readings: Reading[]): { device: DeviceState; out: WindowSummary[] } => {
  const device = createDeviceState();
  const out = readings.flatMap((reading) => pushDeviceReading(device, reading, config));
  return { device, out };
};

test('pushDeviceReading returns a window on the reading that makes it final, and only once', () => {
  const device = createDeviceState();
  assert.deepEqual(pushDeviceReading(device, r(10_000, 1, 1), config), []);
  assert.deepEqual(pushDeviceReading(device, r(64_999, 5, 2), config), []);
  assert.deepEqual(pushDeviceReading(device, r(59_999, 3, 3), config), []); // exactly 5 s late
  assert.deepEqual(pushDeviceReading(device, r(65_000, 7, 4), config), [
    { deviceId: 'a', windowStart: 0, count: 2, min: 1, max: 3, avg: 2 },
  ]);
  assert.deepEqual(pushDeviceReading(device, r(66_000, 9, 5), config), []);
});

test('pushDeviceReading can return several windows at once', () => {
  const device = createDeviceState();
  pushDeviceReading(device, r(59_000, 1, 1), config);
  pushDeviceReading(device, r(61_000, 2, 2), config);
  const out = pushDeviceReading(device, r(500_000, 3, 3), config);
  assert.deepEqual(
    out.map((w) => w.windowStart),
    [0, 60_000],
  );
  assert.deepEqual([...device.openWindows.keys()], [480_000]);
});

test('pushDeviceReading drops invalid, duplicate and late readings', () => {
  const { device } = pushAll([
    r(10_000, 1, 1),
    r(11_000, null, 2), // invalid
    r(11_000, 50, 2), // resend of the invalid reading
    r(10_000, 50, 1), // resend of an accepted reading
    r(12_000, 126, 3), // out of range
    r(20_000, 3, 4),
    r(14_999, 50, 5), // too late
  ]);
  assert.deepEqual(device.openWindows, new Map([[0, { count: 2, min: 1, max: 3, sum: 4 }]]));
});

test('an invalid reading closes no window and does not make later readings late', () => {
  const { device, out } = pushAll([r(10_000, 1, 1), r(200_000, null, 2), r(11_000, 3, 3)]);
  assert.deepEqual(out, []);
  assert.deepEqual(device.openWindows, new Map([[0, { count: 2, min: 1, max: 3, sum: 4 }]]));
});

test('an accepted older reading does not move the newest timestamp back', () => {
  const { device } = pushAll([r(20_000, 1, 1), r(16_000, 1, 2), r(14_000, 50, 3)]);
  assert.equal(device.newestTs, 20_000);
  assert.equal(device.openWindows.get(0)?.count, 2);
});

test('a seq is remembered while a resend of it would not be too late', () => {
  // Seq 2 is missing, so seq 1 is in a range of its own. It is exactly 5 s behind when resent.
  const { device } = pushAll([r(10_000, 1, 1), r(15_000, 1, 3), r(10_000, 50, 1)]);
  assert.deepEqual(device.openWindows, new Map([[0, { count: 2, min: 1, max: 1, sum: 2 }]]));
});

test('a forgotten seq is still not counted twice when it is resent', () => {
  const { device } = pushAll([r(10_000, 1, 1), r(20_000, 1, 3), r(10_000, 50, 1)]);
  assert.deepEqual(device.seqRanges, [{ from: 3, to: 3, newestTs: 20_000 }]);
  assert.deepEqual(device.openWindows, new Map([[0, { count: 2, min: 1, max: 1, sum: 2 }]]));
});

/**
 * Pushes one reading per second, with each pair arriving in reverse order, and returns the most
 * ranges and open windows the device held at any point.
 */
const peakMemory = (readingCount: number, valueOf: (seq: number) => number | null, isLost: (seq: number) => boolean) => {
  const device = createDeviceState();
  let ranges = 0;
  let windows = 0;
  for (let i = 0; i < readingCount; i++) {
    const seq = i % 2 === 0 ? i + 1 : i - 1;

    if (!isLost(seq)) {
      pushDeviceReading(device, r(seq * 1_000, valueOf(seq), seq), config);
    }

    ranges = Math.max(ranges, device.seqRanges.length);
    windows = Math.max(windows, device.openWindows.size);
  }
  return { ranges, windows };
};

test('memory stays small on a long stream that loses readings and has invalid values', () => {
  const peak = peakMemory(
    100_000,
    (seq) => (seq % 37 === 0 ? null : 20),
    (seq) => seq % 10 === 5,
  );
  assert.ok(peak.ranges <= 3, `ranges: ${peak.ranges}`);
  assert.equal(peak.windows, 2);
});

test('memory stays small when a device only ever sends invalid values', () => {
  const peak = peakMemory(
    100_000,
    () => null,
    () => false,
  );
  assert.ok(peak.ranges <= 2, `ranges: ${peak.ranges}`);
  assert.equal(peak.windows, 0);
});
