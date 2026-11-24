# Code Cracker: high-value E2E playthrough suite

Date: 2026-11-24  
Package: `packages/code-cracker`  
Status: approved (conversation)

## Goal

Add a balanced `@prod-playthrough` Playwright suite that covers post-lobby gameplay beyond existing smoke and waiting-room sync: crack-to-result, resign, rematch, two-human race, easy scoring feedback, and multi-guesser Master columns.

## Approach

UI-only playthrough (Approach 1): drive flows through Playwright clicks and existing `data-testid`s. No API shortcuts for scoring/guessing during the critical path. Extend create helpers with optional seats/options for determinism (known secret colors, short AI/auto-score timers).

## Scenarios

New file: `packages/code-cracker/tests/e2e/playthrough.spec.ts`

| # | Test | Browsers | Asserts |
| - | ---- | -------- | ------- |
| 1 | Human Master + AI Guesser progresses | 1 | Lock known secret; AI submits at least one scored guess (or match ends) within timeout |
| 2 | Resign ends match | 1 | Active human+AI → resign confirm → result / completed no-winner path visible |
| 3 | Rematch after finish | 1 | Finish via resign (or crack) → Rematch → waiting room or new ACTIVE game |
| 4 | Two humans: Guesser cracks | 2 | Master locks `[0,1,2,3]` → Guesser submits same → Master scores (or short auto-score) → `result-dialog` with Guesser win |
| 5 | Easy scoring feedback | 1–2 | Create with `scoringMode: 'easy'` → non-perfect guess scored → easy peg-mark / score UI visible |
| 6 | Multi-guesser columns | 1 | Host + two AI guessers → after start/lock, Master sees two `master-col-*` columns |

## Helpers

- Extend `createCodeCrackerGame` with optional `options` and `seats` overrides (`positions`, `scoringMode`, short `autoScoreSeconds` / `aiThinkDelaySeconds`).
- Shared UI helpers (new `tests/e2e/helpers/play.ts` or colocated): `lockSecretViaUi`, `submitGuessViaUi`, `scorePendingViaUi`.
- Deterministic secret: `[0, 1, 2, 3]` with `positions: 4`, `numColors: 4`.

## Scripts

- Add `test:e2e:playthrough`: `playwright test playthrough --workers=1`
- Tag describe with `@prod-playthrough` (aligned with matchwise)
- Leave `@smoke` and `@waiting-room` suites unchanged

## Run commands (reminder)

```bash
npm run build -w multiplayer-framework   # if needed
npx playwright install chromium          # once
npm run test:e2e:smoke -w code-cracker
npm run test:e2e:waiting-room -w code-cracker
npm run test:e2e:playthrough -w code-cracker
npm run test:e2e -w code-cracker         # all package E2E
E2E_REUSE_SERVERS=true npm run test:e2e:playthrough -w code-cracker
```

Requires WebSocket worker + `dev:wrangler` (Playwright config already starts them).

## Out of scope

- Concurrent lobby-join suite
- Production remote smoke matrix changes
- Unit-test duplication of scoring math
- Expanding smoke tags with deep playthroughs
