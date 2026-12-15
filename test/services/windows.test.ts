import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isTooLate } from '../../src/services/rules.ts';
import {
  addToWindow,
  averageOf,
  isWindowFinal,
  toWindowSummary,
  windowStartOf,
  type WindowStats,
} from '../../src/services/windows.ts';
import type { Config } from '../../src/types.ts';

const config: Config = {
  windowMs: 60_000,
  maxLatenessMs: 5_000,
  gapMs: 10_000,
  validRange: { min: -40, max: 125 },
};

test('windowStartOf rounds down to a multiple of windowMs', () => {
  assert.equal(windowStartOf(60_000, 60_000), 60_000);
  assert.equal(windowStartOf(90_000, 60_000), 60_000);
  assert.equal(windowStartOf(119_999, 60_000), 60_000);
  assert.equal(windowStartOf(120_000, 60_000), 120_000);
  assert.equal(windowStartOf(25, 10), 20);
});

test('addToWindow creates a window from its first value', () => {
  const windows = new Map<number, WindowStats>();
  addToWindow(windows, 0, -5);
  assert.deepEqual(windows, new Map([[0, { count: 1, min: -5, max: -5, sum: -5 }]]));
});

test('addToWindow updates every total as values arrive', () => {
  const windows = new Map<number, WindowStats>();
  for (const value of [3, -2, 8]) addToWindow(windows, 0, value);
  assert.deepEqual(windows, new Map([[0, { count: 3, min: -2, max: 8, sum: 9 }]]));
});

test('addToWindow keeps windows separate', () => {
  const windows = new Map<number, WindowStats>();
  addToWindow(windows, 0, 1);
  addToWindow(windows, 60_000, 10);
  addToWindow(windows, 0, 2);
  assert.deepEqual(
    windows,
    new Map([
      [0, { count: 2, min: 1, max: 2, sum: 3 }],
      [60_000, { count: 1, min: 10, max: 10, sum: 10 }],
    ]),
  );
});

test('averageOf divides the sum by the count without rounding', () => {
  assert.equal(averageOf({ count: 3, min: 1, max: 2, sum: 5 }), 5 / 3);
});

test('toWindowSummary builds the output from the totals', () => {
  assert.deepEqual(toWindowSummary('a', 60_000, { count: 4, min: 1, max: 5, sum: 10 }), {
    deviceId: 'a',
    windowStart: 60_000,
    count: 4,
    min: 1,
    max: 5,
    avg: 2.5,
  });
});

test('isWindowFinal is true once the window ended at least maxLatenessMs before the newest ts', () => {
  // The window is 0-60 s. At 64 999 a reading at 59 999 is still accepted; at 65 000 it is too late.
  assert.equal(isWindowFinal(0, 58_000, config), false);
  assert.equal(isWindowFinal(0, 64_999, config), false);
  assert.equal(isWindowFinal(0, 65_000, config), true);
  assert.equal(isWindowFinal(0, 200_000, config), true);
});

test('isWindowFinal uses the given window start and width', () => {
  assert.equal(isWindowFinal(60_000, 124_999, config), false);
  assert.equal(isWindowFinal(60_000, 125_000, config), true);

  const narrow = { ...config, windowMs: 10, maxLatenessMs: 5 };
  assert.equal(isWindowFinal(20, 34, narrow), false);
  assert.equal(isWindowFinal(20, 35, narrow), true);
});

test('isWindowFinal agrees with the lateness rule for the last reading of a window', () => {
  for (const maxLatenessMs of [0, 1, 5_000, 150_000]) {
    for (let newestTs = 59_990 + maxLatenessMs; newestTs <= 60_010 + maxLatenessMs; newestTs++) {
      assert.equal(
        isWindowFinal(0, newestTs, { ...config, maxLatenessMs }),
        isTooLate(59_999, newestTs, maxLatenessMs),
        `maxLatenessMs: ${maxLatenessMs}, newestTs: ${newestTs}`,
      );
    }
  }
});
