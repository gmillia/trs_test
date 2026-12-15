import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generate } from '../scripts/generate.ts';
import { createStream, summarize, type Config, type Reading, type WindowSummary } from '../src/index.ts';

const config: Config = {
  windowMs: 60_000,
  maxLatenessMs: 5_000,
  gapMs: 10_000,
  validRange: { min: -40, max: 125 },
};

// Starts high so that it never collides with the small seqs some tests set by hand.
let nextSeq = 1_000;
/** A reading for device `deviceId` at `ts` ms, with a fresh `seq` unless given. */
const r = (deviceId: string, ts: number, value: number | null, seq = nextSeq++): Reading => ({
  deviceId,
  ts,
  seq,
  value,
});

/** The order `summarize` uses: by `deviceId` as plain strings, then by `windowStart`. */
const bySummarizeOrder = (a: WindowSummary, b: WindowSummary): number => {
  if (a.deviceId !== b.deviceId) {
    return a.deviceId < b.deviceId ? -1 : 1;
  }

  return a.windowStart - b.windowStart;
};

/**
 * Gives the same readings and config to `createStream` and `summarize`, and checks that the stream
 * returns the same windows, each exactly once, with the same values. Returns how many windows came
 * out of `push`, before `end`.
 */
const assertStreamMatchesSummarize = (readings: Reading[], testConfig: Config, label: string): number => {
  const stream = createStream(testConfig);
  const pushed = readings.flatMap((reading) => stream.push(reading));
  const actual = [...pushed, ...stream.end()].sort(bySummarizeOrder);
  const expected = summarize(readings, testConfig);

  // Everything but `avg` must be equal. Comparing the whole lists also catches repeated or missing windows.
  const withoutAvg = ({ avg, ...rest }: WindowSummary) => rest;
  assert.deepEqual(actual.map(withoutAvg), expected.map(withoutAvg), label);

  for (const [i, { avg }] of expected.entries()) {
    assert.ok(Math.abs(actual[i].avg - avg) <= 1e-9, `${label}: avg ${actual[i].avg}, expected ${avg}`);
  }

  return pushed.length;
};

const latenessValues = [0, 5_000, 150_000]; // none, the default, and longer than two windows

test('matches summarize on the sample data', () => {
  const readings: Reading[] = JSON.parse(readFileSync(new URL('../data/sample.json', import.meta.url), 'utf8'));
  const pushedCount = assertStreamMatchesSummarize(readings, config, 'sample');
  assert.ok(pushedCount > 0, 'some windows should come out before the end');
});

test('matches summarize on generated data', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const readings = generate({ seed, devices: 4, minutes: 15 });

    for (const maxLatenessMs of latenessValues) {
      const label = `seed ${seed}, maxLatenessMs ${maxLatenessMs}`;
      const pushedCount = assertStreamMatchesSummarize(readings, { ...config, maxLatenessMs }, label);
      assert.ok(pushedCount > 0, `${label}: some windows should come out before the end`);
    }
  }
});

/** A seeded random integer generator, so a failing input can be reproduced. */
const randomInts = (seed: number) => {
  let state = seed;
  return (below: number): number => {
    state = (state * 48_271) % 2_147_483_647;
    return state % below;
  };
};

/** A few short, very messy readings: many are lost, reordered, invalid, or resent with another value. */
const messyReadings = (seed: number): Reading[] => {
  const randomInt = randomInts(seed);
  const arrivals: { at: number; reading: Reading }[] = [];

  for (let seq = 0; seq < 60; seq++) {
    const deviceId = ['a', 'B', 'a10'][randomInt(3)];
    const ts = seq * 4_000 + randomInt(4_000);
    const value = [null, NaN, 999, 0.1, 0.2, 7, 20, -3][randomInt(8)];
    const sendCount = randomInt(4); // 0 means the reading is lost

    for (let i = 0; i < sendCount; i++) {
      const resentValue = i === 0 ? value : randomInt(100);
      arrivals.push({ at: ts + randomInt(30_000), reading: { deviceId, ts, seq, value: resentValue } });
    }
  }

  return arrivals.sort((a, b) => a.at - b.at).map(({ reading }) => reading);
};

test('matches summarize on small, very messy random data', () => {
  for (let seed = 1; seed <= 1_000; seed++) {
    const readings = messyReadings(seed);

    for (const maxLatenessMs of latenessValues) {
      const label = `seed ${seed}, maxLatenessMs ${maxLatenessMs}`;
      assertStreamMatchesSummarize(readings, { ...config, maxLatenessMs }, label);
    }
  }
});

test('matches summarize when a sensor breaks for a long time and then recovers', () => {
  const readings: Reading[] = [];

  for (let seq = 0; seq < 3_000; seq++) {
    const isBroken = seq >= 100 && seq < 2_900;
    readings.push(r('a', seq * 1_000, isBroken ? null : seq % 50, seq));

    // Every 10th reading is resent with a valid value two readings later.
    if (seq % 10 === 2) {
      readings.push(r('a', (seq - 2) * 1_000, 100, seq - 2));
    }
  }

  assertStreamMatchesSummarize(readings, config, 'broken sensor');
});

test('push returns a window as soon as it is final, and end returns the rest', () => {
  const stream = createStream(config);
  assert.deepEqual(stream.push(r('a', 10_000, 1)), []);
  assert.deepEqual(stream.push(r('a', 64_999, 5)), []);
  assert.deepEqual(stream.push(r('a', 65_000, 7)), [{ deviceId: 'a', windowStart: 0, count: 1, min: 1, max: 1, avg: 1 }]);
  assert.deepEqual(stream.end(), [{ deviceId: 'a', windowStart: 60_000, count: 2, min: 5, max: 7, avg: 6 }]);
});

test('a quiet device keeps its window open until the end, however far other devices move on', () => {
  const stream = createStream(config);
  stream.push(r('quiet', 10_000, 1));
  const pushed = [100_000, 200_000, 300_000].flatMap((ts) => stream.push(r('busy', ts, 2)));
  assert.deepEqual(
    pushed.map((w) => w.deviceId),
    ['busy', 'busy'],
  );

  // The quiet device's window can still change.
  assert.deepEqual(stream.push(r('quiet', 12_000, 3)), []);
  assert.deepEqual(stream.end().sort(bySummarizeOrder), [
    { deviceId: 'busy', windowStart: 300_000, count: 1, min: 2, max: 2, avg: 2 },
    { deviceId: 'quiet', windowStart: 0, count: 2, min: 1, max: 3, avg: 2 },
  ]);
});

test('a valid resend of an invalid reading is still a duplicate', () => {
  const stream = createStream(config);
  stream.push(r('a', 1_000, null, 7));
  stream.push(r('a', 1_000, 5, 7));
  assert.deepEqual(stream.end(), []);
});

test('end returns nothing when there were no readings, or when called again', () => {
  const stream = createStream(config);
  assert.deepEqual(stream.end(), []);
  stream.push(r('a', 1_000, 1));
  assert.equal(stream.end().length, 1);
  assert.deepEqual(stream.end(), []);
});

test('streams do not share state', () => {
  const first = createStream(config);
  const second = createStream(config);
  first.push(r('a', 1_000, 1));
  assert.deepEqual(second.end(), []);
});
