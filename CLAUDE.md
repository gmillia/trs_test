# Working agreement

The task is described in `README.md`, split into tiers. These rules cover how we work through them.

## Scope

- Work only on the step we agreed on. No extra features, refactors or "while I'm here" fixes; mention ideas instead of implementing them.
- One step is one function or piece of functionality, together with its unit tests.
- Each tier has its own branch, created from an up-to-date `main`: `tier-1`, `tier-2-gaps`, `tier-2-streaming`, `tier-3`. Tier 2 is split into two parts, each with its own branch and PR. Merging to `main` is the user's decision.

## The loop for each step

1. **Implement** the step and its unit tests.
2. **Check:** run `npx tsc` and the tests relevant to the step. Use `git status` and `git diff` to confirm that only files the step needed were touched.
3. **Critic:** run a fresh subagent on the diff (see below).
4. **User review:** present the change, the check results and the critic's score. Wait for approval.
5. **Commit** only after approval, then stop before starting the next step.

If the code changes after a check or review, repeat step 2 before committing.

## Critic

- Use a subagent that did not write the code. Give it the diff, the step's goal and the relevant README rules. It reviews only and does not edit files.
- It scores the change 0-10 on correctness against the README, TypeScript quality (precise types, no `any` or unjustified casts), readability, test quality and staying in scope. It lists specific issues behind the score.
- **8 or higher passes.** Below 8, fix the issues and run a new critic, for at most 2 more attempts.
- If the third score is still below 8, stop and show the user all scores and the open issues. Never hide or round up a score.

## Commits

- One commit per function or piece of functionality, including its tests.
- Short, plain message saying what was added, e.g. `Add reading validation`.
- Never commit or push without approval.

## Finishing a tier

Before saying a tier is complete, run the full `npm run test` and `npx tsc`, and report the results. Tests for tiers not started yet do not count, but say so if any fail.

## Code constraints (from the README)

- Node runs the `.ts` files directly, so use erasable syntax only: no `enum`, `namespace` or constructor parameter properties.
- Import with `.ts` extensions, and use `import type` for types.
- Keep the exports and signatures in `src/index.ts` working.
- Tests go in `test/`, mirroring `src/` (e.g. `test/services/rules.test.ts`), and use `node:test`.
- Record assumptions, skipped work and any new dependency or structural change in `NOTES.md`.

## Code style

There is no linter, so keep to these by hand:

- Put a blank line before and after each `if` block, unless it is the first or last thing in its enclosing block.
- Always use braces for `if`, even for a single statement: `{` on the same line after a space, `}` on its own line.
- Give functions names that describe what they do.

## Pull requests

- When a tier is complete and pushed, offer to open a PR from its branch into `main`. Open it only after approval.
- Include a clear title, a short description of what was added, and a "How to test" section.
