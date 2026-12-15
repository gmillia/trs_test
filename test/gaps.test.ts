import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findDeviceGaps } from '../src/gaps.ts';
import { detectGaps, type Config, type Reading } from '../src/index.ts';

const gapMs = 10_000;
const config: Config = {
  windowMs: 60_000,
  maxLatenessMs: 5_000,
  gapMs,
  validRange: { min: -40, max: 125 },
};

// Starts high so that it never collides with the small seqs some tests set by hand.
let nextSeq = 1_000;
/** A reading for device `deviceId` at `ts` ms, with a valid value and a fresh `seq` unless given. */
const r = (deviceId: string, ts: number, value: number | null = 20, seq = nextSeq++): Reading => ({
  deviceId,
  ts,
  seq,
  value,
});

test('findDeviceGaps finds nothing with fewer than two timestamps', () => {
  assert.deepEqual(findDeviceGaps('a', [], gapMs), []);
  assert.deepEqual(findDeviceGaps('a', [50_000], gapMs), []);
});

test('findDeviceGaps reports neighbours more than gapMs apart, but not exactly gapMs', () => {
  assert.deepEqual(findDeviceGaps('a', [1_000, 11_000], gapMs), []);
  assert.deepEqual(findDeviceGaps('a', [1_000, 11_001], gapMs), [{ deviceId: 'a', start: 1_000, end: 11_001 }]);
});

test('findDeviceGaps reports every gap in ts order, whatever the input order', () => {
  // Sorted: 5 000, 9 000, 30 000, 35 000, 100 000. Sorting as strings would put 100 000 first.
  assert.deepEqual(findDeviceGaps('a', [30_000, 5_000, 100_000, 35_000, 9_000], gapMs), [
    { deviceId: 'a', start: 9_000, end: 30_000 },
    { deviceId: 'a', start: 35_000, end: 100_000 },
  ]);
});

test('findDeviceGaps reports a gap once when readings share a ts', () => {
  assert.deepEqual(findDeviceGaps('a', [1_000, 1_000, 20_000, 20_000], gapMs), [
    { deviceId: 'a', start: 1_000, end: 20_000 },
  ]);
});

test('findDeviceGaps does not modify the timestamps', () => {
  const timestamps = [30_000, 5_000, 20_000];
  findDeviceGaps('a', timestamps, gapMs);
  assert.deepEqual(timestamps, [30_000, 5_000, 20_000]);
});

test('detectGaps finds nothing when there are no readings', () => {
  assert.deepEqual(detectGaps([], config), []);
});

test('detectGaps uses ts order, so a late accepted reading can fill a silence', () => {
  const silence = [r('a', 0), r('a', 12_000)];
  assert.deepEqual(detectGaps(silence, config), [{ deviceId: 'a', start: 0, end: 12_000 }]);
  assert.deepEqual(detectGaps([...silence, r('a', 8_000)], config), []);
});

test('detectGaps ignores dropped readings', () => {
  const out = detectGaps(
    [
      r('a', 0, 20, 1),
      r('a', 5_000, null), // invalid
      r('a', 7_000, 20, 1), // duplicate seq
      r('a', 14_000),
      r('a', 8_000), // too late
    ],
    config,
  );
  assert.deepEqual(out, [{ deviceId: 'a', start: 0, end: 14_000 }]);
});

test('detectGaps looks at each device on its own', () => {
  const out = detectGaps([r('a', 0), r('b', 6_000), r('b', 12_000), r('a', 18_000)], config);
  assert.deepEqual(out, [{ deviceId: 'a', start: 0, end: 18_000 }]);
});

test('detectGaps sorts by deviceId as plain strings, then by start', () => {
  const out = detectGaps(
    [r('a2', 0), r('a10', 0), r('B', 0), r('a2', 20_000), r('a10', 20_000), r('B', 20_000), r('B', 100_000)],
    config,
  );
  assert.deepEqual(out, [
    { deviceId: 'B', start: 0, end: 20_000 },
    { deviceId: 'B', start: 20_000, end: 100_000 },
    { deviceId: 'a10', start: 0, end: 20_000 },
    { deviceId: 'a2', start: 0, end: 20_000 },
  ]);
});

test('detectGaps does not modify the input', () => {
  const readings = [r('b', 12_000), r('a', 2_000, null), r('b', 8_000), r('a', 1_000)];
  const before = structuredClone(readings);
  detectGaps(readings, config);
  assert.deepEqual(readings, before);
});
