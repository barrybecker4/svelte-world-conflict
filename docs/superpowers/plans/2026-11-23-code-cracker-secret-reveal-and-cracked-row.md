# Code Cracker Secret Reveal + Cracked Row Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reveal the Secret on any completed match (dialog pegs on cracked wins; Master bar + GuesserNav on all completions) and highlight the winning guess row with a live-only pulse then static glow.

**Architecture:** Pure helpers for force-reveal, celebrate, and cracked-row detection; redact keeps `secret` when `COMPLETED`; UI wiring in ResultDialog, GuesserNav, GuessStack/PegRow, and the game page.

**Tech Stack:** Svelte 5, TypeScript, Vitest (`npm test -w code-cracker`)

## Global Constraints

- Scope: `packages/code-cracker` only (plus docs under `docs/superpowers/`)
- Result dialog still opens only on cracked wins
- No commits unless the user asks

---

### Task 1: Reveal secret on COMPLETED (redact + forceReveal)

**Files:**
- Modify: `packages/code-cracker/src/lib/client/secretReveal.ts`
- Modify: `packages/code-cracker/src/lib/client/secretReveal.test.ts`
- Modify: `packages/code-cracker/src/lib/game/redact.ts`
- Modify: `packages/code-cracker/src/lib/game/redact.test.ts`

- [x] **Step 1:** Update tests: `shouldForceRevealSecret` true for any COMPLETED (including `noWinner`); redact keeps secret for guessers when COMPLETED
- [x] **Step 2:** Implement helpers / redact change; run `npm test -w code-cracker -- src/lib/client/secretReveal.test.ts src/lib/game/redact.test.ts`

### Task 2: GuesserNav shows revealed pegs

**Files:**
- Modify: `packages/code-cracker/src/lib/components/GuesserNav.svelte`
- Modify: `packages/code-cracker/src/routes/game/[gameId]/+page.svelte` (pass secret when needed)

- [x] **Step 1:** When `showSecretStatus` and completed with non-empty secret, render compact `PegRow`; else Locked / Not locked
- [x] **Step 2:** Pass `secret` from page into GuesserNav

### Task 3: ResultDialog shows secret pegs

**Files:**
- Modify: `packages/code-cracker/src/lib/components/ResultDialog.svelte`
- Modify: `packages/code-cracker/src/routes/game/[gameId]/+page.svelte`

- [x] **Step 1:** Add optional `secret: ColorIndex[]` prop; render `PegRow` with `data-testid="result-secret"` when length > 0
- [x] **Step 2:** Pass `g.codeCracker.secret` from page

### Task 4: Cracked-row highlight + live pulse

**Files:**
- Create: `packages/code-cracker/src/lib/client/crackedRow.ts`
- Create: `packages/code-cracker/src/lib/client/crackedRow.test.ts`
- Modify: `packages/code-cracker/src/lib/components/GuessStack.svelte`
- Modify: `packages/code-cracker/src/lib/components/PegRow.svelte`
- Modify: `packages/code-cracker/src/lib/components/MasterColumns.svelte` (pass celebrate if needed)
- Modify: `packages/code-cracker/src/routes/game/[gameId]/+page.svelte`

- [x] **Step 1:** Tests for `isCrackedGuess` / `shouldCelebrateCrack`
- [x] **Step 2:** Implement helpers
- [x] **Step 3:** GuessStack marks perfect-score rows `cracked` + `data-cracked`; pass `celebrate` into PegRow for short pulse
- [x] **Step 4:** Page tracks live crack observation and clears celebrate after ~2.5s

### Task 5: Verify

- [x] **Step 1:** Feature-related unit tests (18) pass; unrelated pre-existing `pendingView` failure remains
