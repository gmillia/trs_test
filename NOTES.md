# Notes

## What I did

- **Tier 1:** `summarize`. The drop rules are in `ingestReadings`, which `detectGaps` uses too, so both accept exactly the same readings.
- **Tier 2, gaps:** `detectGaps`.
- **Tier 2, streaming:** `createStream`, with bounded memory (see below). The tests give it and `summarize` the same data and compare every window: the sample, generated data, 1,000 messy random inputs, and a sensor that breaks and recovers.

The functions the README asks for are directly in `src/`, and their helpers are in `src/services/`. `src/index.ts` is unchanged.

I worked with Claude Code in small steps and reviewed each one before it was committed. `CLAUDE.md` has the rules we followed.

## What I skipped

- **Tier 3 (p95):** I was already over the time box, and preferred to finish and check Tiers 1 and 2.
- **Gaps in the CLI:** `npm start` still prints only the window summaries.

## Streaming memory

For each device, `createStream` keeps only its newest accepted `ts` and two small lists:

- **Open windows**, as running totals without the readings. A window is final once the newest accepted `ts` is at least `maxLatenessMs` past its end, so a device has at most `ceil(maxLatenessMs / windowMs) + 1` of them (2 with the defaults).
- **Seqs, to spot duplicates.** A resend has its original's `ts`, so once that `ts` is too late we can forget the `seq`: the lateness rule would drop the resend anyway. Seqs are stored as runs of consecutive numbers (0-599 is one entry). Without runs, a device that sends only invalid values would add an entry per reading, because its newest accepted `ts` never moves and nothing can be forgotten.

`test/services/deviceStream.test.ts` checks this over 100,000 readings: at most 3 runs and 2 windows when readings are lost or invalid, and at most 2 runs when every value is invalid.

Limits:

- **A device that sends only invalid values and also loses readings** adds one run per loss until it recovers. An exact answer needs this, since a missing `seq` could still arrive and be valid. Each `push` also searches the runs one by one, so thousands of them would make it slower.
- **Runs only help if seqs mostly count up by 1**, as in the sample data. Results are correct either way.
- **Memory grows with the number of devices**, because each one needs its own state.

## Assumptions

- `ts` and `seq` are always valid numbers. The README only describes bad `value`s, so nothing checks the other fields.
- A device never reuses a `seq` for a new reading. `createStream` relies on this, because it forgets old seqs.
- A gap needs an accepted reading on both sides, so silence before a device's first reading or after its last one is not reported.

## Dependencies

Only dev dependencies, for `npx tsc`: `typescript`, and `@types/node` v22 to match the minimum Node version. TypeScript 7 also needs `"types": ["node"]` in `tsconfig.json`. Running the code and tests still needs no install.

## What I'd do next

1. **p95 per window.** Keeping each window's values would make it exact, but the stream's memory would then grow with the number of readings in a window. I'd compare that with an approximate method before choosing.
2. **Limit the runs of a broken device**, so its memory has a fixed maximum. The cost is that results could sometimes differ from `summarize`.
3. **Faster duplicate checks in the stream:** keep the runs sorted and use binary search.
4. **Show gaps in the CLI**, and add a linter for the style rules in `CLAUDE.md`.
