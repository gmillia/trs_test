# Notes

## Dependencies

- Added `typescript` and `@types/node` as dev dependencies, so `npx tsc` can type-check the code. Node strips types without checking them. Running the code and tests still needs no install.
- Set `"types": ["node"]` in `tsconfig.json`, because TypeScript 7 does not load Node's types without it.
- `@types/node` is on v22 to match the minimum Node version in `package.json`.

## Structure

- Internal helpers are in `src/services/`. The functions the README asks for stay directly in `src/`, so `src/index.ts` is unchanged.

## Assumptions

- `ts` and `seq` are always valid numbers. The README only describes bad `value`s, so nothing checks the other fields.
- A gap needs an accepted reading on both sides, so silence before a device's first reading or after its last one is not reported.
