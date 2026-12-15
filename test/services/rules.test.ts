import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isTooLate, isValidValue } from '../../src/services/rules.ts';

const validRange = { min: -40, max: 125 };

test('isValidValue accepts values inside the range, bounds included', () => {
  for (const value of [-40, 0, 20.5, 125]) {
    assert.equal(isValidValue(value, validRange.min, validRange.max), true, `value: ${value}`);
  }
});

test('isValidValue rejects values just outside the range', () => {
  for (const value of [-40.001, 125.001]) {
    assert.equal(isValidValue(value, validRange.min, validRange.max), false, `value: ${value}`);
  }
});

test('isValidValue rejects values that are not finite, even with an unbounded range', () => {
  const unbounded = { min: -Infinity, max: Infinity };
  for (const value of [NaN, Infinity, -Infinity]) {
    assert.equal(isValidValue(value, unbounded.min, unbounded.max), false, `value: ${value}`);
  }
});

test('isTooLate is false when the device has no accepted reading yet', () => {
  assert.equal(isTooLate(0, undefined, 5_000), false);
});

test('isTooLate is false for a reading at or ahead of the newest', () => {
  assert.equal(isTooLate(10_000, 10_000, 5_000), false);
  assert.equal(isTooLate(60_000, 10_000, 5_000), false);
});

test('isTooLate allows exactly maxLatenessMs behind, but no more', () => {
  assert.equal(isTooLate(5_000, 10_000, 5_000), false);
  assert.equal(isTooLate(4_999, 10_000, 5_000), true);
});

test('isTooLate treats a newest ts of 0 as an accepted reading', () => {
  assert.equal(isTooLate(-5_001, 0, 5_000), true);
});
