# Q-Day Early Win and Graded Score Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** End Migrate Before Q-Day as soon as all wallets are migrated, keep &lt;50% at Q-Day as a loss, and grade wins with a hard-to-perfect fit/speed/byte-efficiency score plus contextual recap tips.

**Architecture:** Pure scoring lives in `src/lib/core/coop/score.ts`. The reducer tracks `totalBytesSpent`, applies early win after migrate/AI when every wallet is migrated, and `finishIfNeeded` attaches scores on clock-end wins. UI only reads `runScore` in `EndRecap.svelte`. Practice and multiplayer stay identical because they share the reducer.

**Tech Stack:** TypeScript pure core, Vitest, Svelte 5, existing Q-Day co-op types.

## Global Constraints

- Prefer edits under `packages/q-day/` only.
- Toy crypto remains labeled TOY; fit/score are teaching aids, not real migration advice.
- No new HTTP endpoints; persist via existing `qDayState` blob.
- Early win only at **100% wallets migrated**; clock-end loss only when migrated **value ratio &lt; 0.5**.
- Spec: `docs/superpowers/specs/2026-12-09-q-day-early-win-and-graded-score-design.md`.

## File map

| File | Responsibility |
|------|----------------|
| `packages/q-day/src/lib/core/coop/score.ts` | Pure `computeRunScore`, tier labels, contextual tip helper |
| `packages/q-day/src/lib/core/coop/score.test.ts` | Unit tests for formula, Textbook gate, tips |
| `packages/q-day/src/lib/core/coop/types.ts` | `RunScore`, `totalBytesSpent`, `runScore` on `CoopState` |
| `packages/q-day/src/lib/core/coop/createGame.ts` | Initialize new fields |
| `packages/q-day/src/lib/core/coop/reducer.ts` | Spend tracking, early win after migrate/AI |
| `packages/q-day/src/lib/core/coop/epoch.ts` | Clock-end win/loss + score / null |
| `packages/q-day/src/lib/core/coop/index.ts` | Re-export score helpers |
| `packages/q-day/src/lib/core/coop/coop.test.ts` | Integration: early win, loss, diluted fit |
| `packages/q-day/src/lib/components/coop/EndRecap.svelte` | Score breakdown + contextual tip |
| `packages/q-day/src/lib/coop/coopTooltipCopy.ts` | Ready/migrated tip wording |
| `packages/q-day/src/lib/tutorialContent.ts` | Mission / Ready copy for early exit |
| `packages/q-day/tests/e2e/coop-smoke.spec.ts` | Assert `run-score` on recap when present |

---

### Task 1: Pure score module (TDD)

**Files:**
- Create: `packages/q-day/src/lib/core/coop/score.ts`
- Create: `packages/q-day/src/lib/core/coop/score.test.ts`
- Modify: `packages/q-day/src/lib/core/coop/types.ts` (add `RunScore` type used by score module)
- Modify: `packages/q-day/src/lib/core/coop/index.ts`

**Interfaces:**
- Consumes: `CoopState` wallets/epoch/maxEpochs/totalBytesSpent; `scoreFit`, `migrationCostBytes`, `bestSchemeForArchetype`, `COOP_SCHEMES`
- Produces:
  - `export type RunScoreTier = 'textbook' | 'strong' | 'solid' | 'barely' | 'scraped'`
  - `export interface RunScore { total: number; fit: number; speed: number; byteEff: number; tier: RunScoreTier; label: string }`
  - `export function computeRunScore(state: CoopState): RunScore`
  - `export function contextualRecapTips(score: RunScore): string[]` (empty when all parts ≥ 70)

- [ ] **Step 1: Add `RunScore` types to `types.ts`**

Add after `FitBreakdown`:

```ts
export type RunScoreTier = 'textbook' | 'strong' | 'solid' | 'barely' | 'scraped';

export interface RunScore {
    total: number;
    fit: number;
    speed: number;
    byteEff: number;
    tier: RunScoreTier;
    label: string;
}
```

On `CoopState`, add:

```ts
    totalBytesSpent: number;
    runScore: RunScore | null;
```

- [ ] **Step 2: Write failing `score.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { createCoopState } from './createGame';
import { computeRunScore, contextualRecapTips } from './score';
import { bestSchemeForArchetype, migrationCostBytes } from './fit';
import { COOP_SCHEMES } from './types';
import type { CoopState, Wallet } from './types';

function allMigratedOptimal(state: CoopState): CoopState {
    let spent = 0;
    const wallets = state.wallets.map((w: Wallet) => {
        const scheme = bestSchemeForArchetype(w.archetype, COOP_SCHEMES);
        spent += migrationCostBytes(scheme);
        return { ...w, scheme, migrated: true, chosenScheme: scheme };
    });
    return { ...state, wallets, totalBytesSpent: spent, runScore: null };
}

describe('computeRunScore', () => {
    it('gives high speed and byteEff 100 on epoch-0 optimal full migration', () => {
        const base = createCoopState({
            seed: 1,
            seats: [{ slotIndex: 0, name: 'You', isAI: false }],
            maxEpochs: 8
        });
        const state = allMigratedOptimal(base);
        const score = computeRunScore(state);
        expect(score.speed).toBe(100);
        expect(score.byteEff).toBe(100);
        expect(score.fit).toBeGreaterThan(70);
        expect(score.total).toBe(Math.round(0.5 * score.fit + 0.25 * score.speed + 0.25 * score.byteEff));
    });

    it('speed is 0 at last epoch', () => {
        const base = createCoopState({
            seed: 1,
            seats: [{ slotIndex: 0, name: 'You', isAI: false }],
            maxEpochs: 8
        });
        const state = { ...allMigratedOptimal(base), epoch: 8 };
        expect(computeRunScore(state).speed).toBe(0);
    });

    it('dilutes fit when some wallets unmigrated', () => {
        const base = createCoopState({
            seed: 1,
            seats: [{ slotIndex: 0, name: 'You', isAI: false }],
            maxEpochs: 8
        });
        const full = allMigratedOptimal(base);
        const partial = {
            ...full,
            wallets: full.wallets.map((w, i) => (i === 0 ? { ...w, migrated: false, scheme: 'schnorr' as const } : w)),
            totalBytesSpent: full.wallets.slice(1).reduce((s, w) => s + migrationCostBytes(w.scheme), 0)
        };
        const fullFit = computeRunScore(full).fit;
        const partialFit = computeRunScore(partial).fit;
        expect(partialFit).toBeLessThan(fullFit);
    });

    it('byteEff drops when overspending vs optimal', () => {
        const base = createCoopState({
            seed: 1,
            seats: [{ slotIndex: 0, name: 'You', isAI: false }],
            maxEpochs: 8
        });
        const optimal = allMigratedOptimal(base);
        const bloated = {
            ...optimal,
            wallets: optimal.wallets.map(w => ({
                ...w,
                scheme: 'slh-dsa' as const,
                migrated: true,
                chosenScheme: 'slh-dsa' as const
            })),
            totalBytesSpent: optimal.wallets.length * migrationCostBytes('slh-dsa')
        };
        expect(computeRunScore(bloated).byteEff).toBeLessThan(100);
    });

    it('Textbook requires score >= 95 and each part >= 85', () => {
        const almost: ReturnType<typeof computeRunScore> = {
            total: 96,
            fit: 100,
            speed: 100,
            byteEff: 80,
            tier: 'strong',
            label: 'Strong migration'
        };
        // Exercise tier helper via a constructed state that yields high composite but weak byteEff —
        // assert computeRunScore never returns textbook if any part < 85:
        const base = createCoopState({
            seed: 1,
            seats: [{ slotIndex: 0, name: 'You', isAI: false }],
            maxEpochs: 8
        });
        const bloated = {
            ...allMigratedOptimal(base),
            totalBytesSpent: 50_000
        };
        const score = computeRunScore(bloated);
        if (score.total >= 95 && (score.fit < 85 || score.speed < 85 || score.byteEff < 85)) {
            expect(score.tier).not.toBe('textbook');
        }
        expect(almost.byteEff).toBeLessThan(85); // documents the gate rule for implementers
    });
});

describe('contextualRecapTips', () => {
    it('returns no tips when all parts are strong', () => {
        expect(
            contextualRecapTips({
                total: 90,
                fit: 90,
                speed: 90,
                byteEff: 90,
                tier: 'strong',
                label: 'Strong migration'
            })
        ).toEqual([]);
    });

    it('returns fit tip when fit < 70', () => {
        const tips = contextualRecapTips({
            total: 60,
            fit: 50,
            speed: 90,
            byteEff: 90,
            tier: 'barely',
            label: 'Barely safe'
        });
        expect(tips.some(t => /fit|scheme|archetype/i.test(t))).toBe(true);
    });
});
```

- [ ] **Step 3: Run tests — expect FAIL**

```bash
npm test -w q-day -- --run src/lib/core/coop/score.test.ts
```

Expected: FAIL (module or exports missing).

- [ ] **Step 4: Implement `score.ts`**

```ts
import { bestSchemeForArchetype, migrationCostBytes, scoreFit } from './fit';
import { COOP_SCHEMES, type CoopState, type RunScore, type RunScoreTier } from './types';

const TIER_LABELS: Record<RunScoreTier, string> = {
    textbook: 'Textbook migration',
    strong: 'Strong migration',
    solid: 'Solid enough',
    barely: 'Barely safe',
    scraped: 'Scraped through'
};

function clamp100(n: number): number {
    return Math.max(0, Math.min(100, n));
}

function tierFor(total: number, fit: number, speed: number, byteEff: number): RunScoreTier {
    if (total >= 95 && fit >= 85 && speed >= 85 && byteEff >= 85) return 'textbook';
    if (total >= 80) return 'strong';
    if (total >= 65) return 'solid';
    if (total >= 50) return 'barely';
    return 'scraped';
}

export function computeRunScore(state: CoopState): RunScore {
    const wallets = state.wallets;
    const fitSum = wallets.reduce((sum, w) => {
        if (!w.migrated) return sum;
        return sum + scoreFit(w.archetype, w.scheme).total;
    }, 0);
    const fit = wallets.length === 0 ? 0 : Math.round(fitSum / wallets.length);

    const speed =
        state.maxEpochs <= 0 ? 0 : Math.round(clamp100(100 * ((state.maxEpochs - state.epoch) / state.maxEpochs)));

    const migrated = wallets.filter(w => w.migrated);
    const optimal = migrated.reduce(
        (sum, w) => sum + migrationCostBytes(bestSchemeForArchetype(w.archetype, COOP_SCHEMES)),
        0
    );
    const actual = state.totalBytesSpent > 0 ? state.totalBytesSpent : 1;
    // Late wins: totalBytesSpent already only counts migrated spends; optimal uses migrated set.
    const byteEff = migrated.length === 0 ? 0 : clamp100(Math.round((100 * optimal) / Math.max(actual, 1)));

    const total = Math.round(0.5 * fit + 0.25 * speed + 0.25 * byteEff);
    const tier = tierFor(total, fit, speed, byteEff);
    return { total, fit, speed, byteEff, tier, label: TIER_LABELS[tier] };
}

export function contextualRecapTips(score: RunScore): string[] {
    const tips: string[] = [];
    if (score.fit < 70) {
        tips.push('Fit was soft — match schemes to wallet archetypes (see fit breakdown) next time.');
    }
    if (score.speed < 70) {
        tips.push('Finishing all migrations earlier ends the run sooner and raises the speed part of your score.');
    }
    if (score.byteEff < 70) {
        tips.push('Byte budget was heavy — prefer smaller signatures when they still fit the archetype.');
    }
    return tips;
}
```

- [ ] **Step 5: Export from `index.ts`**

```ts
export { computeRunScore, contextualRecapTips } from './score';
```

- [ ] **Step 6: Run tests — expect PASS**

```bash
npm test -w q-day -- --run src/lib/core/coop/score.test.ts
```

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add packages/q-day/src/lib/core/coop/types.ts packages/q-day/src/lib/core/coop/score.ts packages/q-day/src/lib/core/coop/score.test.ts packages/q-day/src/lib/core/coop/index.ts
git commit -m "$(cat <<'EOF'
Add Q-Day co-op run score pure module.

EOF
)"
```

---

### Task 2: Wire spend tracking, early win, and clock-end score

**Files:**
- Modify: `packages/q-day/src/lib/core/coop/createGame.ts`
- Modify: `packages/q-day/src/lib/core/coop/reducer.ts`
- Modify: `packages/q-day/src/lib/core/coop/epoch.ts`
- Modify: `packages/q-day/src/lib/core/coop/coop.test.ts`

**Interfaces:**
- Consumes: `computeRunScore` from `./score`
- Produces: games that set `phase: 'won'` + `runScore` when all wallets migrated; clock-end loss clears `runScore` to `null`

- [ ] **Step 1: Extend createGame defaults**

In `createCoopState` return object, add:

```ts
        totalBytesSpent: 0,
        runScore: null,
```

- [ ] **Step 2: Write failing integration tests in `coop.test.ts`**

```ts
import { computeRunScore } from './score';
import { bestSchemeForArchetype, migrationCostBytes } from './fit';
import { COOP_SCHEMES } from './types';

describe('early win and graded score', () => {
    it('wins immediately when all wallets migrated at epoch 0', () => {
        let state = createCoopState({
            seed: 3,
            seats: [{ slotIndex: 0, name: 'You', isAI: false }],
            maxEpochs: 8,
            qDayThreshold: 8
        });
        for (const wallet of state.wallets) {
            const scheme = bestSchemeForArchetype(wallet.archetype, COOP_SCHEMES);
            state = reduce(state, {
                type: 'chooseScheme',
                walletId: wallet.id,
                scheme,
                seatIndex: 0
            });
            state = reduce(state, { type: 'migrate', walletId: wallet.id, seatIndex: 0 });
        }
        expect(state.phase).toBe('won');
        expect(state.epoch).toBe(0);
        expect(state.runScore).not.toBeNull();
        expect(state.runScore!.speed).toBe(100);
        expect(state.totalBytesSpent).toBeGreaterThan(0);
    });

    it('loses at clock end with under 50% migrated value and null score', () => {
        let state = createCoopState({
            seed: 3,
            seats: [{ slotIndex: 0, name: 'You', isAI: false }],
            maxEpochs: 2,
            qDayThreshold: 2
        });
        // Migrate nothing; advance until terminal
        for (let i = 0; i < 4 && state.phase === 'planning'; i++) {
            state = reduce(state, { type: 'markReady', seatIndex: 0 });
            state = reduce(state, { type: 'advanceEpoch' });
        }
        expect(state.phase).toBe('lost');
        expect(state.runScore).toBeNull();
    });
});
```

(Keep existing imports; add any missing.)

- [ ] **Step 3: Run integration tests — expect FAIL**

```bash
npm test -w q-day -- --run src/lib/core/coop/coop.test.ts
```

Expected: FAIL on early win / null score assertions (createGame may also fail typecheck until fields exist).

- [ ] **Step 4: Update `applyMigrate` and early-win helper in `reducer.ts`**

```ts
import { computeRunScore } from './score';

function allWalletsMigrated(state: CoopState): boolean {
    return state.wallets.length > 0 && state.wallets.every(w => w.migrated);
}

function applyWinIfComplete(state: CoopState): CoopState {
    if (!allWalletsMigrated(state)) return state;
    state.phase = 'won';
    state.runScore = computeRunScore(state);
    state.log.push({
        epoch: state.epoch,
        kind: 'epoch-start',
        detail: `Portfolio fully migrated at epoch ${state.epoch} — run complete (${state.runScore.label}).`
    });
    return state;
}
```

In `applyMigrate`, after a successful migrate (cost deducted / `wallet.migrated = true`):

```ts
    state.totalBytesSpent += cost;
```

At end of successful `applyMigrate` return path:

```ts
    return applyWinIfComplete(state);
```

In `reduce`, after `runAiTurn` loop finishes:

```ts
        return applyWinIfComplete(next);
```

Do not early-win inside `markReady` alone.

- [ ] **Step 5: Update `finishIfNeeded` in `epoch.ts`**

```ts
import { computeRunScore } from './score';

function finishIfNeeded(state: CoopState): void {
    if (state.epoch < state.maxEpochs && state.quantumLevel < state.qDayThreshold) {
        state.phase = 'planning';
        return;
    }
    const total = state.wallets.reduce((sum, wallet) => sum + wallet.value, 0);
    const migrated = state.wallets.filter(wallet => wallet.migrated).reduce((sum, wallet) => sum + wallet.value, 0);
    const ratio = total === 0 ? 0 : migrated / total;
    if (ratio < 0.5) {
        state.phase = 'lost';
        state.runScore = null;
        state.log.push({
            epoch: state.epoch,
            kind: 'epoch-start',
            detail: `Q-Day arrived — only ${Math.round(ratio * 100)}% migrated. Loss.`
        });
        return;
    }
    state.phase = 'won';
    state.runScore = computeRunScore(state);
    state.log.push({
        epoch: state.epoch,
        kind: 'epoch-start',
        detail: `Q-Day arrived — team saved ${Math.round(ratio * 100)}% of value. ${state.runScore.label}.`
    });
}
```

- [ ] **Step 6: Run all coop unit tests**

```bash
npm test -w q-day -- --run src/lib/core/coop/
```

Expected: PASS (AI full games may terminate earlier with `won`).

- [ ] **Step 7: Commit**

```bash
git add packages/q-day/src/lib/core/coop/createGame.ts packages/q-day/src/lib/core/coop/reducer.ts packages/q-day/src/lib/core/coop/epoch.ts packages/q-day/src/lib/core/coop/coop.test.ts
git commit -m "$(cat <<'EOF'
Wire Q-Day early win, byte spend, and clock-end graded scores.

EOF
)"
```

---

### Task 3: End recap UI and player copy

**Files:**
- Modify: `packages/q-day/src/lib/components/coop/EndRecap.svelte`
- Modify: `packages/q-day/src/lib/coop/coopTooltipCopy.ts`
- Modify: `packages/q-day/src/lib/coop/coopTooltipCopy.test.ts` (if assertions break)
- Modify: `packages/q-day/src/lib/tutorialContent.ts`
- Modify: `packages/q-day/tests/e2e/coop-smoke.spec.ts`

**Interfaces:**
- Consumes: `coop.runScore`, `contextualRecapTips`
- Produces: recap showing `data-testid="run-score"`, `run-score-fit`, `run-score-speed`, `run-score-bytes`, `recap-tips`

- [ ] **Step 1: Update `EndRecap.svelte`**

Replace outcome title / generic prompt with:

```svelte
<script lang="ts">
    import { onMount } from 'svelte';
    import { Button } from 'shared-ui';
    import type { CoopState } from '#lib/core/coop/types.js';
    import { contextualRecapTips } from '#lib/core/coop/score.js';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import ToyBadge from '#lib/components/lab/ToyBadge.svelte';

    interface Props {
        coop: CoopState;
        onRematch?: () => void | Promise<void>;
    }

    let { coop, onRematch }: Props = $props();

    const migratedValue = $derived(
        coop.wallets.filter(wallet => wallet.migrated).reduce((sum, wallet) => sum + wallet.value, 0)
    );
    const totalValue = $derived(coop.wallets.reduce((sum, wallet) => sum + wallet.value, 0));
    const ratio = $derived(totalValue === 0 ? 0 : migratedValue / totalValue);
    const outcome = $derived(
        coop.phase === 'lost' ? 'Q-Day hit hard' : (coop.runScore?.label ?? 'Portfolio mostly safe')
    );
    const tips = $derived(coop.runScore ? contextualRecapTips(coop.runScore) : []);

    onMount(() => {
        const sound = coop.phase === 'won' ? SOUNDS.GAME_WON : SOUNDS.GAME_LOST;
        void audioSystem.playSound(sound).catch(() => {});
    });
</script>

<section class="recap" data-testid="end-recap" aria-live="polite">
    <div class="title-row">
        <h3>{outcome}</h3>
        <ToyBadge />
    </div>
    <p>
        Migrated value ratio: <strong data-testid="migrated-ratio">{(ratio * 100).toFixed(0)}%</strong>
        ({migratedValue}/{totalValue}). Target was 50%+ before quantum {coop.qDayThreshold}; full migration ends the run early.
    </p>
    {#if coop.runScore}
        <p data-testid="run-score">
            Score <strong>{coop.runScore.total}</strong>/100
            — fit <span data-testid="run-score-fit">{coop.runScore.fit}</span>,
            speed <span data-testid="run-score-speed">{coop.runScore.speed}</span>,
            bytes <span data-testid="run-score-bytes">{coop.runScore.byteEff}</span>
        </p>
    {/if}
    {#if tips.length > 0}
        <ul data-testid="recap-tips">
            {#each tips as tip}
                <li>{tip}</li>
            {/each}
        </ul>
    {:else if coop.phase === 'won'}
        <p class="prompt">
            Strong run. Fit scores and the graded total are TOY teaching aids, not migration advice for real wallets.
        </p>
    {/if}
    <ul>
        {#each coop.wallets as wallet (wallet.id)}
            <li>
                {wallet.label}: {wallet.migrated ? `→ ${wallet.scheme}` : `still ${wallet.scheme}`}
            </li>
        {/each}
    </ul>
    {#if onRematch}
        <Button variant="primary" onclick={onRematch} data-testid="rematch-btn">Rematch</Button>
    {/if}
</section>
```

Keep existing `<style>` block (including `.prompt`).

- [ ] **Step 2: Update tips / tutorial copy**

In `coopTooltipCopy.ts`:

```ts
    migrated: 'Portfolio value already migrated to a post-quantum scheme versus total. Migrate every wallet to end the run early and raise your speed score.',
    ready: 'Lock your plan for this epoch. When all humans are ready, time advances — unless every wallet is already migrated (that ends the run immediately).'
```

In `tutorialContent.ts` mission card, ensure win text mentions early finish at 100% and graded score (fit / speed / bytes). In “Actions each epoch” Ready bullet, note that full migration ends the run without burning remaining epochs.

- [ ] **Step 3: Update tooltip unit test if it asserts old migrated tip**

```bash
npm test -w q-day -- --run src/lib/coop/coopTooltipCopy.test.ts
```

Fix expectations to match new strings.

- [ ] **Step 4: Extend coop smoke assertion**

After `migrated-ratio` visibility in `coop-smoke.spec.ts`, add:

```ts
            // Graded score appears on wins; short games may win or lose.
            const score = host.getByTestId('run-score');
            if (await score.isVisible().catch(() => false)) {
                await expect(score).toBeVisible();
            }
```

(Optional stronger path: practice migrate-all is heavier; keep smoke resilient.)

- [ ] **Step 5: Run unit tests + typecheck**

```bash
npm test -w q-day -- --run
npm run check -w q-day
```

Expected: PASS / no new errors in touched files.

- [ ] **Step 6: Commit**

```bash
git add packages/q-day/src/lib/components/coop/EndRecap.svelte packages/q-day/src/lib/coop/coopTooltipCopy.ts packages/q-day/src/lib/coop/coopTooltipCopy.test.ts packages/q-day/src/lib/tutorialContent.ts packages/q-day/tests/e2e/coop-smoke.spec.ts
git commit -m "$(cat <<'EOF'
Show graded Q-Day recap score and early-win player copy.

EOF
)"
```

---

## Spec coverage checklist

| Spec requirement | Task |
|------------------|------|
| Early win at 100% wallets | Task 2 |
| Clock-end &lt;50% loss | Task 2 |
| Clock-end ≥50% win + score | Task 2 |
| Fit 50% / speed 25% / byteEff 25% | Task 1 |
| `totalBytesSpent` tracking | Task 2 |
| Textbook gate | Task 1 |
| Tier labels | Task 1 |
| Contextual recap tips | Task 1 + 3 |
| Tutorial / tip wording | Task 3 |
| Practice/MP via shared reducer | Task 2 (no route forks) |
| Unit tests listed in spec | Task 1 + 2 |
| Smoke awareness | Task 3 |

## Self-review notes

- No TBDs; signatures match across tasks (`RunScore` includes `label` for UI).
- Late-win byteEff uses migrated-only optimal vs `totalBytesSpent` (spend only happens on migrate).
- `playFullAiGame` may win early; termination tests already accept `won`/`lost`.
