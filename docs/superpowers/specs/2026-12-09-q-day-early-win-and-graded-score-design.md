# Q-Day co-op: early win and graded score

Date: 2026-12-09  
Package: `packages/q-day`  
Scope: Migrate Before Q-Day win conditions, composite run score, and end recap copy.

## Goals

- End the run as soon as **all wallets are migrated** (no Ready-spam through remaining epochs).
- Keep **&lt;50% migrated value at Q-Day** as a **loss**; **≥50% at Q-Day** as a **win**.
- Give **degrees of winning** via a composite 0–100 score (fit + speed + byte efficiency).
- Make a **perfect / Textbook** result hard (near-optimal scheme fit, early finish, efficient byte spend).
- Replace always-on “improve next time” recap copy with **contextual** tips from weak score parts.
- Keep practice and multiplayer on the **same pure reducer** (`src/lib/core/coop/`).

## Non-goals

- Changing campaign stars, Lab, or toy crypto schemes themselves.
- Persisting high scores / leaderboards across sessions.
- Auto-selecting schemes or blocking “bad” migrations.
- Changing lobby, WebSocket, or rematch flows beyond reacting to earlier `won`/`lost`.
- Tuning AI to chase the new perfect score (AI may improve later; not required for this pass).

## Current behavior (problem)

- [`finishIfNeeded`](packages/q-day/src/lib/core/coop/epoch.ts) only evaluates win/lose when `epoch >= maxEpochs` or `quantumLevel >= qDayThreshold`.
- Win is binary: migrated value ratio ≥ 0.5.
- Fit scores are teaching-only during play; they never affect the outcome.
- [`EndRecap`](packages/q-day/src/lib/components/coop/EndRecap.svelte) always shows a generic improvement prompt, even at 100% migrated.
- Players who migrate everything early must still Ready through the clock; the recap cannot distinguish a lucky random run from a strong one.

## Chosen approach

**Composite 0–100 + tier label**, with early finish only at 100% wallet migration.

### Outcome rules

```mermaid
flowchart TD
  migrate[Migrate or AI turn]
  check100{All wallets migrated?}
  earlyWin[phase won + compute score]
  ready[Ready / advance epoch]
  clock{epoch at max or quantum at Q-Day?}
  ratio{migrated value ratio}
  loss[phase lost]
  lateWin[phase won + compute score]

  migrate --> check100
  check100 -->|yes| earlyWin
  check100 -->|no| ready
  ready --> clock
  clock -->|no| migrate
  clock -->|yes| ratio
  ratio -->|under 50 percent| loss
  ratio -->|50 percent or more| lateWin
```

1. After each successful `migrate` and after `runAiTurn`, if **every wallet has `migrated === true`**, set `phase = 'won'` and compute the run score immediately (do not wait for epoch advance).
2. When the clock ends (`finishIfNeeded`):
   - migrated value / total value **&lt; 0.5** → `phase = 'lost'` (no score / UI shows dash).
   - otherwise → `phase = 'won'` and compute score (partial migrations allowed).
3. Early win is **not** available at the 50% threshold—only at **100% of wallets migrated**.

### Score formula (wins only)

Weights: **fit 50%**, **speed 25%**, **byte efficiency 25%**.

1. **Fit** — For each wallet, if migrated use `scoreFit(archetype, scheme).total`, else **0**. Average over **all** wallets (unmigrated pull the average down on late wins).
2. **Speed** — `100 * (maxEpochs - epoch) / maxEpochs` at the moment of win (epoch 0 early win → 100; last epoch → 0).
3. **Byte efficiency** — Maintain `totalBytesSpent` (increment by `migrationCostBytes(scheme)` on each successful migrate).  
   Let `optimal` = sum of `migrationCostBytes(bestSchemeForArchetype(w))` over wallets included in the efficiency set; `actual` = bytes spent for those same wallets.  
   For early (100%) wins, include all wallets. For late wins, include **migrated wallets only** in both optimal and actual.  
   `byteEff = clamp(0, 100, round(100 * optimal / max(actual, 1)))`.  
   Epoch block-byte **refills must not** affect this metric—only cumulative spend.

Composite: `score = round(0.5 * fit + 0.25 * speed + 0.25 * byteEff)`.

**Perfect / Textbook gate:** score **≥ 90** and **each part ≥ 80**. Random PQ choices can still win; clearing Textbook should be uncommon.

### Tiers (player-facing)

| Condition | Label |
|-----------|--------|
| Textbook gate | Textbook migration |
| score ≥ 80 and not Textbook | Strong migration |
| score 65–79 | Solid enough |
| score 50–64 | Barely safe |
| win with score &lt; 50 | Scraped through |
| loss | Q-Day hit hard (existing loss framing OK) |

### Recap UI

- Title from tier (or loss).
- Migrated % (keep).
- Show **score**, tier, and **fit / speed / bytes** breakdown (`data-testid`s for smoke).
- Contextual tip only when a part is weak (e.g. fit &lt; 70 → scheme/archetype; speed &lt; 70 → early 100% ends the run; byteEff &lt; 70 → smaller schemes when they still fit). No generic “improve” when all parts are strong.

## State & API shape

Extend pure [`CoopState`](packages/q-day/src/lib/core/coop/types.ts):

- `totalBytesSpent: number` (default 0 at create).
- `runScore: null | { total: number; fit: number; speed: number; byteEff: number; tier: string }` (null while playing / on loss).

Compute score in a small pure module (e.g. `src/lib/core/coop/score.ts`) called from:

- reducer after migrate / after AI turn when 100% migrated;
- `finishIfNeeded` on clock-end win.

No new HTTP endpoints; existing action → reduce → save path already persists `qDayState`.

## Implementation touchpoints

| Area | Files |
|------|--------|
| Types + create | `types.ts`, `createGame.ts` |
| Spend tracking | `reducer.ts` `applyMigrate` |
| Early win + score | `reducer.ts`, new `score.ts`, `epoch.ts` `finishIfNeeded` |
| Recap + tips | `EndRecap.svelte`, optional tip helpers in `coopTooltipCopy.ts` |
| Tutorial / tips | `tutorialContent.ts`, `coopTooltipCopy.ts` (Ready / win wording: early exit at 100%) |
| Tests | `coop.test.ts` + focused `score.test.ts`; adjust e2e if recap assertions change |
| Exports | `core/coop/index.ts` |

Practice [`practice/+page.svelte`](packages/q-day/src/routes/practice/+page.svelte) and multiplayer [`action/+server.ts`](packages/q-day/src/routes/api/game/[gameId]/action/+server.ts) need no special win logic if the reducer owns early win.

## Testing

- Unit: 100% migrate at epoch 0 → `won`, high speed, score present.
- Unit: clock end with &lt;50% → `lost`, `runScore === null`.
- Unit: clock end with 50–99% → `won`, fit diluted by unmigrated zeros.
- Unit: overspend schemes → byteEff &lt; 100; optimal path → 100.
- Unit: Textbook gate fails if any part &lt; 80 even when total ≥ 90.
- Existing AI full-game termination tests still pass (may win earlier).
- Smoke: recap shows score / migrated ratio; early-win path optional if easy to drive.

## Honesty

Keep TOY labeling. Fit and score remain teaching aids, not real migration advice ([`HONESTY.md`](packages/q-day/HONESTY.md)).

## Out of scope follow-ups

- Leaderboard / best-score localStorage.
- AI that optimizes the composite score.
- Mid-run UI preview of “projected score if you ready now.”
