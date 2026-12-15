import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isValidValue } from '../src/rules.ts';

const validRange = { min: -40, max: 125 };

test('isValidValue accepts values inside the range, bounds included', () => {
  for (const value of [-40, 0, 20.5, 125]) {
    assert.equal(isValidValue(value, validRange), true, `value: ${value}`);
  }
});

test('isValidValue rejects values just outside the range', () => {
  for (const value of [-40.001, 125.001]) {
    assert.equal(isValidValue(value, validRange), false, `value: ${value}`);
  }
});

test('isValidValue rejects values that are not finite numbers, whatever the range', () => {
  const unbounded = { min: -Infinity, max: Infinity };
  for (const value of [null, NaN, Infinity, -Infinity]) {
    assert.equal(isValidValue(value, unbounded), false, `value: ${value}`);
  }
});
