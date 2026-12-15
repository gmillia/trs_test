import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addToWindow, averageOf, windowStartOf, type WindowStats } from '../../src/services/windows.ts';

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
