# Depths & Dragons — agent coding hints

## Module boundaries (`src/lib/game`)

Pure rules and types live under `src/lib/game/` (split by domain: `character/types`, `map/types`, `turn/`, …). Dependency direction:

- **App** (`src/routes`, `src/lib/components`, `src/lib/server`) and **session worker** (`worker/`) may import from `src/lib/game` (or future `@dnd/game-core`).
- **`src/lib/game` must not** import `$lib/…` (except paths inside `game/`), `$app`, `$env`, Svelte, `multiplayer-framework`, or `shared-ui`. ESLint enforces this (`eslint.config.js` at repo root).

See [docs/MODULARIZATION-PLAN.md](./docs/MODULARIZATION-PLAN.md) for the phased extraction plan.

## LLM-only game state updates

**Do not infer or repair game state from DM prose, player chat, or event text using regular expressions, keyword lists, or other string heuristics.**

Structured turns use three LLM calls per beat (PlayerBeatPlan → Narrative → Bookkeeping). Bookkeeping returns Zod-validated `BookkeepingDiff` JSON; the server applies it deterministically.

| OK in TypeScript | Not OK in TypeScript |
|------------------|----------------------|
| Apply validated JSON (`entityStates`, `deltas`, `objectiveUpdate`, …) | Regex or keyword matching on narrative to set HP, XP, map, or entity state |
| Deterministic mechanics (pathfinding, dice, spell-slot caps, XP split from entity transitions) | “Repair” missing bookkeeping fields by parsing narration |
| Policy guards (strip unauthorized spell slots, merge beat-plan door states already in JSON) | New fallbacks that guess intent from free text when the LLM omitted a field |

If bookkeeping omits a change, fix the **prompt**, **schema hint**, or **validation warnings** — not TypeScript prose parsers.

See [docs/STRUCTURED-TURNS-PLAN.md](./docs/STRUCTURED-TURNS-PLAN.md) for the turn pipeline.

## Examples

- **XP after combat:** player beat plan may list `defeatedEntities`; the server merges those (and infers defeat from structured PC hit/damage rolls when one monster remains in the room) into bookkeeping `entityStates` before XP is awarded. Bookkeeping should still emit `mapUpdate.entityStates` with `state: "defeated"`. `computeAutoXpAwards` reacts to transitions and backfills defeated monsters missing an award key.
- **OOC sheet corrections:** bookkeeping emits explicit `deltas` / `entityStates` / `objectiveUpdate`; server does not scrape OOC player text or DM narrative with regexes or keyword lists.
- **Display-only stripping** (e.g. removing leaked “Combat Status” blocks from chat) is fine; that does not mutate saved game state.
