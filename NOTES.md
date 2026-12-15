# Notes

## Dependencies

- Added `typescript` and `@types/node` as dev dependencies, so `npx tsc` can type-check the code. Node strips types without checking them. Running the code and tests still needs no install.
- Set `"types": ["node"]` in `tsconfig.json`, because TypeScript 7 does not load Node's types without it.
- `@types/node` is on v22 to match the minimum Node version in `package.json`.

## Structure

- Internal helpers are in `src/services/`. The functions the README asks for stay directly in `src/`, so `src/index.ts` is unchanged.

## Streaming memory

For each device, `createStream` keeps only its newest accepted `ts` and two small lists:

- **Open windows**, as running totals without the readings. A window is final once the newest accepted `ts` is at least `maxLatenessMs` past its end, so a device has at most `ceil(maxLatenessMs / windowMs) + 1` of them (2 with the defaults).
- **Seqs, to spot duplicates.** A resend has its original's `ts`, so once that `ts` is too late we can forget the `seq`: the lateness rule would drop the resend anyway. Seqs are stored as runs of consecutive numbers (0-599 is one entry). Every run we keep has a reading at most `maxLatenessMs` behind the newest accepted `ts`, so there are never more runs than readings from that point on. Without runs, a device that sends only invalid values would add an entry per reading, because its newest accepted `ts` never moves and nothing can be forgotten.

`test/services/deviceStream.test.ts` checks this over 100,000 readings: at most 3 runs and 2 windows when readings are lost or invalid, and at most 2 runs when every value is invalid.

What the bound depends on:

- **A device that sends only invalid values and also loses readings** adds one run per loss, until an accepted reading moves its newest `ts` far enough forward. An exact answer needs this, since a missing `seq` could still arrive and be valid. Capping the number of runs would fix the limit, at the cost of sometimes differing from `summarize`.
- **Seqs must mostly count up by 1**, as they do in the sample data. If not, results are still correct, but runs save nothing.
- **Memory grows with the number of devices**, because each one needs its own state.

## Assumptions

- `ts` and `seq` are always valid numbers. The README only describes bad `value`s, so nothing checks the other fields.
- A device never reuses a `seq` for a new reading. `createStream` relies on this, because it forgets old seqs.
- A gap needs an accepted reading on both sides, so silence before a device's first reading or after its last one is not reported.
