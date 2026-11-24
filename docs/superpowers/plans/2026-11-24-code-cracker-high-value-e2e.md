# Code Cracker High-Value E2E Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a balanced `@prod-playthrough` Playwright suite for Code Cracker covering crack-to-result, resign, rematch, two-human race, easy scoring, and multi-guesser columns.

**Architecture:** UI-only playthrough driven by existing `data-testid`s. Extend create helper with seats/options; add shared play helpers; one new `playthrough.spec.ts`. Smoke and waiting-room suites stay unchanged.

**Tech Stack:** Playwright, TypeScript, `e2e-shared`, Code Cracker on port 5193 via `dev:wrangler`

## Global Constraints

- Scope: `packages/code-cracker` (plus this plan/spec under `docs/superpowers/`)
- Tag: `@prod-playthrough`; script `test:e2e:playthrough`
- Deterministic secret `[0,1,2,3]`; short `autoScoreSeconds` / `aiThinkDelaySeconds`
- Work on local `master`; commit only if the user asks

## File map

| File | Responsibility |
| ---- | -------------- |
| `tests/e2e/helpers/game-setup.ts` | Optional seats/options on create |
| `tests/e2e/helpers/play.ts` | lock / submit / score / resign UI helpers |
| `tests/e2e/playthrough.spec.ts` | Six playthrough scenarios |
| `package.json` | `test:e2e:playthrough` script |

---

### Task 1: Helpers

**Files:**
- Modify: `packages/code-cracker/tests/e2e/helpers/game-setup.ts`
- Create: `packages/code-cracker/tests/e2e/helpers/play.ts`

- [x] **Step 1:** Extend `createCodeCrackerGame` to accept `seats` and `options` overrides (merge with defaults)
- [x] **Step 2:** Add `lockSecretViaUi`, `fillColorSlots`, `submitGuessViaUi`, `scorePendingViaUi`, `resignViaUi` in `play.ts`

**Produces:**
- `createCodeCrackerGame(page, name, { seats?, options?, withAiGuesser? })`
- `lockSecretViaUi(page, colors: number[])`
- `submitGuessViaUi(page, colors: number[])`
- `scorePendingViaUi(page)`
- `resignViaUi(page)`

---

### Task 2: Playthrough suite + script

**Files:**
- Create: `packages/code-cracker/tests/e2e/playthrough.spec.ts`
- Modify: `packages/code-cracker/package.json`

- [x] **Step 1:** Six tests per design (AI progress, resign, rematch, two-human crack, easy scoring, multi-guesser columns)
- [x] **Step 2:** Add `"test:e2e:playthrough": "playwright test playthrough --workers=1"`

---

### Task 3: Verify

- [x] **Step 1:** Run `npm run test:e2e:playthrough -w code-cracker` and fix flakes
- [x] **Step 2:** Remind user of run commands (smoke / waiting-room / playthrough / all)
