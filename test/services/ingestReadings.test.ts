import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ingestReadings, isSeqSeenForDevice } from '../../src/services/ingestReadings.ts';
import type { Config, Reading } from '../../src/types.ts';

const config: Config = {
  windowMs: 60_000,
  maxLatenessMs: 5_000,
  gapMs: 10_000,
  validRange: { min: -40, max: 125 },
};

const r = (deviceId: string, ts: number, value: number | null, seq: number): Reading => ({ deviceId, ts, seq, value });

test('ingestReadings keeps good readings in arrival order, not ts order', () => {
  const out = ingestReadings([r('b', 3_000, 10, 1), r('a', 2_000, 20, 1), r('b', 1_000, 30, 2)], config);
  assert.deepEqual(out, [
    { deviceId: 'b', ts: 3_000, value: 10 },
    { deviceId: 'a', ts: 2_000, value: 20 },
    { deviceId: 'b', ts: 1_000, value: 30 },
  ]);
});

test('ingestReadings drops invalid values', () => {
  const out = ingestReadings([r('a', 1_000, null, 1), r('a', 2_000, NaN, 2), r('a', 3_000, 126, 3), r('a', 4_000, 10, 4)], config);
  assert.deepEqual(out, [{ deviceId: 'a', ts: 4_000, value: 10 }]);
});

test('ingestReadings drops a repeated seq per device, even if the first arrival was dropped', () => {
  const out = ingestReadings(
    [r('a', 1_000, 10, 1), r('a', 1_000, 20, 1), r('a', 2_000, null, 2), r('a', 2_000, 30, 2), r('b', 1_000, 40, 1)],
    config,
  );
  assert.deepEqual(out, [
    { deviceId: 'a', ts: 1_000, value: 10 },
    { deviceId: 'b', ts: 1_000, value: 40 },
  ]);
});

test('ingestReadings measures lateness against the newest accepted reading of the same device', () => {
  const out = ingestReadings(
    [
      r('a', 10_000, 10, 1),
      r('b', 90_000, 20, 1), // another device
      r('a', 90_000, null, 2), // not accepted
      r('a', 5_000, 30, 3), // exactly maxLatenessMs behind 10 000
      r('a', 4_999, 40, 4), // too late: the newest is still 10 000
    ],
    config,
  );
  assert.deepEqual(
    out.map(({ value }) => value),
    [10, 20, 30],
  );
});

test('isSeqSeenForDevice is true only for seqs already in the set', () => {
  const deviceSeenSeqs = new Set([0, 7]);
  assert.equal(isSeqSeenForDevice(deviceSeenSeqs, 0), true);
  assert.equal(isSeqSeenForDevice(deviceSeenSeqs, 7), true);
  assert.equal(isSeqSeenForDevice(deviceSeenSeqs, 8), false);
});

test('isSeqSeenForDevice does not record the seq it checks', () => {
  const deviceSeenSeqs = new Set<number>();
  assert.equal(isSeqSeenForDevice(deviceSeenSeqs, 7), false);
  assert.equal(isSeqSeenForDevice(deviceSeenSeqs, 7), false);
});
