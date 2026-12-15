import { isTooLate } from './rules.ts';

/**
 * A run of consecutive seqs from one device that have all arrived, e.g. 4, 5, 6 is `from: 4, to: 6`.
 * A missing seq splits a run in two, so a range never covers a seq that has not arrived.
 */
export type SeqRange = {
  /** First seq in the run, inclusive. */
  from: number;
  /** Last seq in the run, inclusive. */
  to: number;
  /** Newest `ts` of the readings in the run. */
  newestTs: number;
};

/** Whether `seq` has already arrived, meaning it is inside one of the device's `ranges`. */
export function isSeqInRanges(ranges: readonly SeqRange[], seq: number): boolean {
  return ranges.some((range) => range.from <= seq && seq <= range.to);
}

/**
 * Records a `seq` that is not in `ranges` yet. Updates `ranges` in place.
 *
 * If the seq is next to one range, extend it; if it fills the hole between two, join them;
 * otherwise start a new range.
 */
export function addSeqToRanges(ranges: SeqRange[], seq: number, ts: number): void {
  const rangeBefore = ranges.find((range) => range.to === seq - 1);
  const rangeAfter = ranges.find((range) => range.from === seq + 1);

  if (rangeBefore !== undefined && rangeAfter !== undefined) {
    rangeBefore.to = rangeAfter.to;
    rangeBefore.newestTs = Math.max(rangeBefore.newestTs, rangeAfter.newestTs, ts);
    ranges.splice(ranges.indexOf(rangeAfter), 1);
    return;
  }

  if (rangeBefore !== undefined) {
    rangeBefore.to = seq;
    rangeBefore.newestTs = Math.max(rangeBefore.newestTs, ts);
    return;
  }

  if (rangeAfter !== undefined) {
    rangeAfter.from = seq;
    rangeAfter.newestTs = Math.max(rangeAfter.newestTs, ts);
    return;
  }

  ranges.push({ from: seq, to: seq, newestTs: ts });
}

/**
 * The `ranges` that still need remembering. Once every reading in a range is too late, a resend of
 * any of them would be dropped as too late anyway, so its seqs no longer matter.
 */
export function forgetOldRanges(ranges: readonly SeqRange[], newestTs: number, maxLatenessMs: number): SeqRange[] {
  return ranges.filter((range) => !isTooLate(range.newestTs, newestTs, maxLatenessMs));
}
