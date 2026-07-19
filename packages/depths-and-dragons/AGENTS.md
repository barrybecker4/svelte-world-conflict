# Depths & Dragons — agent coding hints

## Inheritance

This nested `AGENTS.md` is intentional. Parent: [../../AGENTS.md](../../AGENTS.md). Tools that load `AGENTS.md` hierarchically should apply the repo root first, then this file for work under `packages/depths-and-dragons` (and related `@dnd/game-core` rules below). On conflict, this file wins. Sibling [../mastery-quest/AGENTS.md](../mastery-quest/AGENTS.md) does not apply here. Full monorepo rules: [Package AGENTS.md inheritance](../../AGENTS.md#package-agentsmd-inheritance).

## Overview

Unofficial 5e-style multiplayer adventure with an LLM game master. Players chat; a structured turn pipeline (PlayerBeatPlan → Narrative → Bookkeeping → Sheet sync) produces Zod-validated JSON that the server applies to maps, objectives, and character sheets—never by parsing DM prose with regex.

**Tech stack:** SvelteKit 2 / Svelte 5, TypeScript, Tailwind 4, Cloudflare Pages + Workers / Durable Objects, shared `multiplayer-framework` WebSockets, dedicated session worker for LLM + game WebSocket, pure rules in `@dnd/game-core` (`packages/dnd-game-core`).

Domain glossary: [CONTEXT.md](./CONTEXT.md). Architecture decisions for this package: [0001-llm-only-game-state.md](docs/adr/0001-llm-only-game-state.md)–[0004-llm-json-normalization-in-worker.md](docs/adr/0004-llm-json-normalization-in-worker.md) (also listed in CONTEXT.md). Repo-wide ADRs: [CONTEXT-MAP.md](../../CONTEXT-MAP.md) ([0001-monorepo-shared-multiplayer-framework.md](../../docs/adr/0001-monorepo-shared-multiplayer-framework.md)–[0005-agpl-network-copyleft.md](../../docs/adr/0005-agpl-network-copyleft.md)).

## Module boundaries (`@dnd/game-core`)

Pure rules and types live in the workspace package `packages/dnd-game-core` (`@dnd/game-core`). Scenario/map JSON lives in `packages/dnd-game-core/data/`. The scenario catalog is [`../dnd-game-core/data/scenarios/catalog.json`](../dnd-game-core/data/scenarios/catalog.json); adding a scenario means creating data artifacts under `packages/dnd-game-core/data/`, updating the catalog, then running `generate:scenario-registry`, `generate:map-variants`, `sync:scenario-assets`, and `validate:scenarios` in this package (scripts read/write `@dnd/game-core` data). Dependency direction:

- **App** (`src/routes`, `src/lib/components`, `src/lib/server`) and **session worker** (`worker/`) import `@dnd/game-core/…`.
- **`@dnd/game-core` must not** import `$lib/…`, `$app`, `$env`, Svelte, `multiplayer-framework`, or `shared-ui`. ESLint enforces this ([../../eslint.config.js](../../eslint.config.js)).

ADR: [0002-dnd-game-core-boundary.md](docs/adr/0002-dnd-game-core-boundary.md). Phased extraction: [docs/MODULARIZATION-PLAN.md](./docs/MODULARIZATION-PLAN.md).

## LLM-only game state updates

**Do not infer or repair game state from DM prose, player chat, or event text using regular expressions, keyword lists, or other string heuristics.**

Structured turns use four LLM calls per beat (PlayerBeatPlan → Narrative → Bookkeeping → Sheet sync). Bookkeeping returns Zod-validated `BookkeepingDiff` JSON for world state (map, events, objectives); a dedicated sheet-sync call interprets player turns and narrative into `deltas` (inventory, currency, HP, etc.). The session worker generates/corrects LLM JSON; **Bookkeeping integrity** (`@dnd/game-core/bookkeeping/integrity/bookkeepingIntegrity`) soft-validates, enforces policy, merges combat/objectives/TPK, and applies.

| OK in TypeScript                                                                               | Not OK in TypeScript                                                        |
| ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Apply validated JSON (`entityStates`, `deltas`, `objectiveUpdate`, …)                          | Regex or keyword matching on narrative to set HP, XP, map, or entity state  |
| Deterministic mechanics (pathfinding, dice, spell-slot caps, XP split from entity transitions) | “Repair” missing bookkeeping fields by parsing narration                    |
| Policy guards (strip unauthorized spell slots, merge beat-plan door states already in JSON)    | New fallbacks that guess intent from free text when the LLM omitted a field |

If bookkeeping omits a change, fix the **prompt**, **schema hint**, or **soft-validation warnings** (integrity) — not TypeScript prose parsers.

Freeform vertical map floors use discover entries' `levelDelta` (`"up"` | `"down"` | `"same"`) inside bookkeeping `mapUpdate` JSON — not label regex in TypeScript. Blueprint mode uses structured `levelTransition` instead.

ADRs: [0001-llm-only-game-state.md](docs/adr/0001-llm-only-game-state.md), [0003-structured-turn-pipeline.md](docs/adr/0003-structured-turn-pipeline.md). Pipeline detail: [docs/STRUCTURED-TURNS-PLAN.md](./docs/STRUCTURED-TURNS-PLAN.md).

## Bug fixes — do not add regex intent parsers

When saved state does not match what players asked for (party split, map, HP, inventory, objectives):

1. Trace the **structured turn pipeline** (PlayerBeatPlan → Narrative → Bookkeeping → Sheet sync) — see which LLM owns the missing field.
2. Check whether that LLM was **skipped** (e.g. OOC-only beat plan) or its JSON was **stripped by Bookkeeping integrity** (policy / merges). For missing combat rolls, doors, or regroup prep after a plan returned, check **Player beat plan finalizer** (`@dnd/game-core/turn/finalize/playerBeatPlanFinalizer`) before prompts.
3. Fix **prompts**, **schema hints**, **soft-validation warnings**, or **pipeline conditions** — never add `*_PATTERN` / keyword matching on player chat or DM narrative to infer intent.
4. Regression guards: [`../dnd-game-core/src/party/partyLayoutFromText.guard.test.ts`](../dnd-game-core/src/party/partyLayoutFromText.guard.test.ts) and [`../dnd-game-core/src/map/core/levels/mapLevelInference.guard.test.ts`](../dnd-game-core/src/map/core/levels/mapLevelInference.guard.test.ts) fail if new `*_PATTERN` constants are added for NL intent.

## Structured LLM JSON

ADR: [0004-llm-json-normalization-in-worker.md](docs/adr/0004-llm-json-normalization-in-worker.md). Normalize provider payloads in `worker/llm` (`normalizeStructuredLlmResponse`, `parseStructuredResponse`) before Zod. Workers AI may wrap JSON in `{ "response": string | object }` only; other wrapper keys fail fast. `@dnd/game-core` `parse*` functions expect schema-shaped objects — do not add envelope unwrapping or prose fallbacks there; fix prompts or the worker normalizer instead.

## Examples

- **XP after combat:** player beat plan may list `defeatedEntities`; the server merges those (and infers defeat from structured PC hit/damage rolls when one monster remains in the room) into bookkeeping `entityStates` before XP is awarded. Bookkeeping should still emit `entityStates` on `mapUpdate` with `state: "defeated"`. `computeAutoXpAwards` reacts to transitions and backfills defeated monsters missing an award key.
- **OOC sheet corrections:** the sheet-sync LLM reads player turns and narrative and emits explicit `deltas`; bookkeeping handles map/objectives. Server does not scrape player or DM text with regexes or keyword lists.
- **Display-only stripping** (e.g. removing leaked “Combat Status” blocks from chat) is fine; that does not mutate saved game state.
