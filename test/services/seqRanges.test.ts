import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addSeqToRanges, forgetOldRanges, isSeqInRanges, type SeqRange } from '../../src/services/seqRanges.ts';

/** The ranges after `seqs` arrive in this order, one reading per second (seq 3 has `ts` 3 000). */
const rangesAfter = (seqs: number[]): SeqRange[] => {
  const ranges: SeqRange[] = [];
  for (const seq of seqs) addSeqToRanges(ranges, seq, seq * 1_000);
  return ranges;
};

test('isSeqInRanges is true from the first to the last seq of a range, and false in a hole', () => {
  const ranges = rangesAfter([0, 1, 2, 4, 5]);
  for (const seq of [0, 1, 2, 4, 5]) {
    assert.equal(isSeqInRanges(ranges, seq), true, `seq: ${seq}`);
  }
  for (const seq of [-1, 3, 6]) {
    assert.equal(isSeqInRanges(ranges, seq), false, `seq: ${seq}`);
  }
});

test('isSeqInRanges is false when nothing has arrived', () => {
  assert.equal(isSeqInRanges([], 0), false);
});

test('addSeqToRanges keeps consecutive seqs in one range', () => {
  assert.deepEqual(rangesAfter([0, 1, 2]), [{ from: 0, to: 2, newestTs: 2_000 }]);
});

test('addSeqToRanges starts a new range after a missing seq', () => {
  assert.deepEqual(rangesAfter([0, 1, 2, 4, 5]), [
    { from: 0, to: 2, newestTs: 2_000 },
    { from: 4, to: 5, newestTs: 5_000 },
  ]);
});

test('addSeqToRanges joins two ranges when the missing seq arrives', () => {
  assert.deepEqual(rangesAfter([0, 1, 2, 4, 5, 3]), [{ from: 0, to: 5, newestTs: 5_000 }]);
  // The later range was stored first this time.
  assert.deepEqual(rangesAfter([4, 5, 0, 1, 2, 3]), [{ from: 0, to: 5, newestTs: 5_000 }]);
});

test('addSeqToRanges extends a range backwards without losing its newest ts', () => {
  assert.deepEqual(rangesAfter([5, 4, 3]), [{ from: 3, to: 5, newestTs: 5_000 }]);
});

test('addSeqToRanges keeps the newest ts, whichever reading it came from', () => {
  const extendedForward: SeqRange[] = [{ from: 0, to: 0, newestTs: 5_000 }];
  addSeqToRanges(extendedForward, 1, 4_000);
  assert.deepEqual(extendedForward, [{ from: 0, to: 1, newestTs: 5_000 }]);

  const extendedBackward: SeqRange[] = [{ from: 1, to: 1, newestTs: 4_000 }];
  addSeqToRanges(extendedBackward, 0, 5_000);
  assert.deepEqual(extendedBackward, [{ from: 0, to: 1, newestTs: 5_000 }]);

  // Joining: the newest ts can be in the range before, the range after, or the reading between them.
  for (const [before, between, after] of [[9_000, 1_000, 2_000], [1_000, 9_000, 2_000], [1_000, 2_000, 9_000]]) {
    const joined: SeqRange[] = [
      { from: 0, to: 0, newestTs: before },
      { from: 2, to: 2, newestTs: after },
    ];
    addSeqToRanges(joined, 1, between);
    assert.deepEqual(joined, [{ from: 0, to: 2, newestTs: 9_000 }]);
  }
});

test('forgetOldRanges keeps a range exactly maxLatenessMs old and forgets an older one', () => {
  const ranges: SeqRange[] = [
    { from: 0, to: 2, newestTs: 4_999 },
    { from: 4, to: 6, newestTs: 5_000 },
    { from: 8, to: 9, newestTs: 10_000 },
  ];
  assert.deepEqual(forgetOldRanges(ranges, 10_000, 5_000), [
    { from: 4, to: 6, newestTs: 5_000 },
    { from: 8, to: 9, newestTs: 10_000 },
  ]);
});
