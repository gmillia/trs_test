import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findDeviceGaps } from '../src/gaps.ts';

const gapMs = 10_000;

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
