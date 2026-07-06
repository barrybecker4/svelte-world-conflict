# Modularization plan — enforced boundaries for Depths & Dragons

The code is already split into small, single-purpose, well-tested files. This plan does **not** split files further. It hardens four boundaries so subsystems are testable in isolation and the worker can no longer silently re-couple to app internals.

Maps to the four recommendations:

| #   | Recommendation                                                                | Phase   |
| --- | ----------------------------------------------------------------------------- | ------- |
| 2   | Split `src/lib/game/types.ts` by domain                                       | Phase 1 |
| 1   | Extract a pure game-rules package (`@dnd/game-core`)                          | Phase 2 |
| 4   | Interface the worker `llm/` / `rag/` / `image/` subsystems                    | Phase 3 |
| 3   | Explicit input/output for DM-turn phases (drop the mutable `DmTurnState` bag) | Phase 4 |

Execution order is dependency-safe: types split first (de-risks extraction), then the package, then the provider interfaces and turn-phase I/O on top of the now-stable core.

---

## Invariants to preserve (do not regress)

- **LLM-only state rule** ([AGENTS.md](../AGENTS.md)): no regex/keyword heuristics that derive HP/XP/map/entity state from prose. Refactors move code; they must not add prose parsers.
- **No behavior change.** Every phase is a pure refactor. `npm run check -w depths-and-dragons` and `npm test -w depths-and-dragons` must stay green at every commit.
- **Worker bundling.** The worker has no separate build step — `wrangler` (esbuild) bundles `worker/index.ts` and follows imports directly; `worker/tsconfig.json` only `include`s `../src/lib/game/**`. Any package must be consumable as **TS source** by both wrangler and Vite (see Phase 2 packaging decision).
- **Two consumers.** `src/lib/game` is imported by the SvelteKit app (via `$lib/game/...`) and the worker (via `../../src/lib/game/...`, 130+ imports across ~20 files). Both must keep resolving.

Baseline before starting: confirm `npm run check -w depths-and-dragons`, `npm test -w depths-and-dragons`, and `npm run lint` are green and record current test count.

**Status:** All phases complete (0–4). Game logic in `@dnd/game-core`; worker DM turn uses immutable `DmTurnCtx` plus typed phase results (`BeatPlanPhaseResult`, `MovementPhaseResult`, `NarrativePhaseResult`) threaded in `executeDmTurn`; providers are injected on `DmTurnCtx` (`LLMProvider`, `RagService`, `ImageProvider`).

---

## Phase 0 — Guardrails (prep)

Goal: make boundary violations visible before and after each phase.

1. Add an ESLint boundary rule so new violations fail CI:
    - Forbid `src/lib/game/**` from importing `$lib/` (anything outside game), `multiplayer-framework`, `shared-ui`, Svelte, `$app`, `$env`. Use `no-restricted-imports` (or `eslint-plugin-boundaries`).
    - This codifies "game logic is pure" and will immediately flag the one current leak (`slotDisplay.ts`).
2. Add a tiny dependency-direction note to `AGENTS.md`: app → game-core, worker → game-core; never the reverse.

Verification: lint flags exactly `slotDisplay.ts`. Risk: none (additive).

---

## Phase 1 — Split `types.ts` by domain (Recommendation 2)

`src/lib/game/types.ts` is 526 lines holding every domain's types (sheet, map, blueprint, scenario, chat, party, level, exploration). Almost every file imports from it, so all domains are transitively coupled.

### Steps

1. Create per-domain type files next to their domain:
    - `character/types.ts` — `Abilities`, `Item`, `Spell`, `SpellSlots`, `CharacterSheet`, `PlayerSetup`
    - `chat/types.ts` — `ChatAuthor`, `ChatKind`, `ChatMessage`, `DndOutgoingMessage`
    - `event/types.ts` — `EventKind`, `GameEvent`, `EventLog`
    - `party/types.ts` — `PartyGroup`, `PartyLayout`
    - `scenario/types.ts` — `Scenario*`, `ScenarioObjective*`, `ScenarioOutcomes`
    - `level/types.ts` — `LevelDefinition`, `Required*`, `LevelTransition`, `ContentBudget`, `ScenarioLevelConstraints`, `Blueprint*`, `AuthoredTileGrid`, `LevelBlueprint`, `*LevelState`, `EntityRuntimeState`
    - `map/types.ts` — `Map*`, `ExplorationMap`, `MapRegionAppearance`, `PendingImage`, `VisualEntity`
    - `game/types.ts` (top-level) — keeps the aggregates that span domains: `GameStatus`, `DndGameState`, `Player`, `GameRecord`, `OpenGameInfo`, `OpenGamesList`.
2. Keep `src/lib/game/types.ts` as a **barrel** that re-exports everything from the new files. This means **zero import churn** for existing code in this phase.
3. (Optional, incremental) Migrate imports to the specific domain modules opportunistically; not required for correctness.

### Verification

- `npm run check` + `npm test` green. Because `types.ts` still re-exports the full surface, nothing downstream changes.

### Risk / rollback

- Low. Pure type move behind a barrel. Rollback = revert the file split; the barrel keeps callers working either way.

Size: ~1 day. Self-contained.

---

## Phase 2 — Extract `@dnd/game-core` (Recommendation 1)

Turn `src/lib/game/` into a real workspace package so the worker↔app dependency becomes an enforced contract with a defined public surface.

### Pre-req fix (blocker)

`src/lib/game/player/slotDisplay.ts` is the only file using the `$lib` alias. Change its two imports to relative (`../types`, `./playerReclaim`). After this, `src/lib/game` is fully self-contained except for `zod` and `rot-js` (both already deps).

### Packaging decision: source package (no build step)

Both consumers bundle TS directly (wrangler/esbuild for the worker, Vite for the app), so prefer an **internal source package** over the `tsc`→`dist` model used by `multiplayer-framework`. This avoids a build step and stale-`dist` drift.

`packages/dnd-game-core/package.json`:

```json
{
    "name": "@dnd/game-core",
    "private": true,
    "type": "module",
    "exports": { ".": "./src/index.ts", "./*": "./src/*.ts" },
    "dependencies": { "rot-js": "^2.2.1", "zod": "^3.24.0" }
}
```

Fallback if type resolution across packages is unhappy under `moduleResolution: bundler`: add a `tsc` build + `exports` to `dist` and a root `prebuild` step like the existing `multiplayer-framework` pattern.

### Steps

1. `git mv packages/depths-and-dragons/src/lib/game packages/dnd-game-core/src` (preserve history).
2. Add `packages/dnd-game-core/package.json` (above) and a `tsconfig.json`.
3. Author `src/index.ts` as the public surface (re-export domain barrels: types, dice, sheet, bookkeeping, turn, level, map, party, scenario, character, spell, etc.). Keep subpath exports (`@dnd/game-core/dice`) for granular imports.
4. Add `"@dnd/game-core": "*"` to `depths-and-dragons/package.json` deps.
5. Rewrite imports in the two consumers (mechanical search/replace):
    - worker: `../../src/lib/game/<x>` → `@dnd/game-core/<x>` (or from the barrel).
    - app: `$lib/game/<x>` → `@dnd/game-core/<x>`.
    - **Transition aid to shrink the diff:** leave a thin `src/lib/game/index.ts` (and/or keep the `$lib/game` alias pointing at a shim) that re-exports from `@dnd/game-core`, so app imports can migrate gradually. Worker imports should move fully (they're the boundary we're enforcing).
6. Update `worker/tsconfig.json` `include` (drop `../src/lib/game/**`, add the package path or rely on node resolution).
7. Update Phase 0 ESLint rule to target the package instead of `src/lib/game`.

### Verification

- `npm install` (links workspace), then `npm run check`, `npm test` (move the co-located `*.test.ts` with their sources — they should run from the new package or be picked up by the existing vitest config; confirm test count matches baseline).
- `npm run dev:wrangler -w depths-and-dragons` boots; worker bundles without the `../src/lib/game` path.
- A production-style worker bundle (`wrangler deploy --dry-run` against `worker/wrangler.toml`) resolves `@dnd/game-core`.

### Risk / rollback

- Highest-churn phase (import rewrites + test relocation + two bundlers). Mitigations: the Phase 1 barrel keeps the public surface stable; the `src/lib/game` re-export shim lets the app migrate incrementally; do the worker import rewrite in one commit and verify the bundle immediately.
- Rollback = revert the move commit; the shim means app code is unaffected even mid-migration.

Size: 2–3 days, mostly mechanical + verification.

---

## Phase 3 — Interface the worker providers (Recommendation 4)

`worker/llm/` already exposes `LLMProvider` via `worker/llm/index.ts`. Give `rag/` and `image/` the same treatment so the turn pipeline depends on interfaces, not internals.

### Steps

1. **RAG:** define `RagService` in `worker/rag/index.ts`:
    ```ts
    export interface RagService {
        queryRules(query: string, opts?: RagQueryOpts): Promise<RagSnippet[]>;
        queryLore(query: string, opts?: RagQueryOpts): Promise<RagSnippet[]>;
    }
    export function createRagService(env: DndWorkerEnv): RagService; // wraps keyword/vectorize modes
    ```
    Phases call `ragService.queryRules(...)` instead of importing `rag/query`, `rag/queryLore`, `rag/keywordSearch` directly.
2. **Image:** `worker/image/index.ts` already exists; formalize an `ImageProvider` interface (real `WorkersAIImage` + existing `StubImageProvider` already imply it) and a `createImageProvider(env)` factory. Have `generateSceneImage.ts` depend on the interface.
3. Construct the providers once in `executeDmTurn` (alongside `createLLMProvider`) and pass them on `DmTurnCtx`/`DmTurnHost`, so phases receive injected services rather than reaching into modules.

### Verification

- `StubImageProvider` + an in-memory `RagService` fake let `bookkeepingPhase`/`narrativePhase` tests run without Workers AI or Vectorize bindings. Existing provider tests still pass.

### Risk / rollback

- Low–medium. Interfaces wrap existing functions; no logic change. Rollback = inline the factory calls again.

Size: 1–2 days.

---

## Phase 4 — Explicit DM-turn phase I/O (Recommendation 3)

The pipeline (`worker/dmTurn/runDmTurn.ts`) is clean as a sequence but phases mutate one shared `DmTurnState`. Give each phase typed inputs/outputs so it's a near-pure unit.

### Steps

1. Define per-phase result types in `worker/dmTurn/types.ts`:
    - `BeatPlanResult { beatPlan, partyResult, done }`
    - `MovementResult { movementResolution, validatedMovement, movementAlreadyApplied }`
    - `NarrativeResult { narrative, imagePrompt, rules, lore, resolvedRolls }`
    - `BookkeepingResult { /* diff applied, events */ }`
2. Change signatures from `runXPhase(state): Promise<void>` to `runXPhase(input): Promise<XResult>`. The orchestrator threads results explicitly:
    ```ts
    const beat = await runBeatPlanPhase(ctx);
    if (beat.done) return;
    const movement = await runMovementPhase(ctx, beat);
    const narrative = await runNarrativePhase(ctx, beat, movement);
    const book = await runBookkeepingPhase(ctx, beat, movement, narrative);
    await runEpiloguePhase(ctx, book);
    ```
    Keep a small immutable `ctx` (game, ids, provider, ragService, imageProvider, scenario, flags) separate from per-phase results. `game` is still mutated in place (that's the persisted aggregate) — the win is that _cross-phase signals_ become explicit parameters instead of hidden state fields.
3. Each phase test constructs `ctx` + the specific upstream result(s) it needs, not the whole `DmTurnState`.

### Verification

- `npm test` green; phase tests no longer need to build a full `DmTurnState`. Save/broadcast/scene-image tail in `executeDmTurn` unchanged.

### Risk / rollback

- Medium (touches the hottest path). Do it phase-by-phase: convert one phase's output to a return value, thread it, keep the rest on the bag, repeat. Rollback per phase.

Size: 2–3 days.

---

## Sequencing & checkpoints

```
Phase 0 (guardrails)  →  Phase 1 (split types)  →  Phase 2 (extract game-core)
                                                          ↓
                              Phase 3 (provider interfaces)  →  Phase 4 (phase I/O)
```

- Each phase is independently shippable and green; stop after any phase and the codebase is better, not half-migrated.
- Phases 1–2 deliver the highest leverage (enforced worker↔app boundary + testable rules engine). Phases 3–4 are worth doing if the turn pipeline keeps growing; lower urgency.
- Hard gate after every phase: `npm run check -w depths-and-dragons` + `npm test -w depths-and-dragons` + `npm run lint`, plus a local `dev:wrangler` smoke run after Phase 2.
