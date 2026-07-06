# @dnd/game-core

Pure D&D rules, types, and mechanics for **Depths & Dragons**. No Svelte, no Cloudflare Workers, no LLM calls.

Domain terms (rules layer): [CONTEXT.md](./CONTEXT.md). Product and structured-turn terms: [depths-and-dragons/CONTEXT.md](../depths-and-dragons/CONTEXT.md).

Consumed as **TypeScript source** by:

- `packages/depths-and-dragons` (SvelteKit app + session worker via `wrangler` / Vite)

There is no `dist` build step; bundlers resolve this package directly.

## Layout

| Path                  | Contents                                                                      |
| --------------------- | ----------------------------------------------------------------------------- |
| `src/`                | Game logic (dice, sheets, turns, maps, scenarios, bookkeeping, …)             |
| `data/scenarios/`     | Scenario JSON + level-constraint files                                        |
| `data/monsters/`      | Monster compendium (`compendium.json`) — combat, XP, spawn tier by `entityId` |
| `data/maps/`          | Authored blueprint variants (`variant-a`–`d`) and baked tile JSON             |
| `data/srd/`           | SRD RAG chunks + `raw/` sources for ingest                                    |
| `data/lore/{packId}/` | Scenario lore chunks + `raw/lore.md` (matches `lorePackId` in scenario JSON)  |

Ingest/embed/upload scripts live in `depths-and-dragons` (`npm run ingest:srd`, `ingest:lore`, …).

## Imports

```ts
import type { GameRecord } from '@dnd/game-core/types';
import { resolveDifficulty } from '@dnd/game-core/game/difficulty';
import { PLAYER_COLORS } from '@dnd/game-core/player/limits';
```

Subpath imports match files under `src/` (see `package.json` `exports` and [IMPORTS.md](./IMPORTS.md)).

## Tests

Unit tests live next to sources (`*.test.ts`). Integration tests (`*.integration.test.ts`) exercise the shared structured-turn orchestrator in `src/turn/server/applyStructuredServerBeat.ts` across movement, combat, doors, party, and lifecycle modules.

```bash
# Game-core only (from repo root)
npm run test -w @dnd/game-core

# Integration subset only
npm run test:integration -w @dnd/game-core

# All depths + game-core (includes map validation)
npm run test -w depths-and-dragons
```

Map validation (`validate:maps`) runs as part of `npm run test -w depths-and-dragons` and reads `data/maps/` here.

## Typecheck

```bash
cd packages/dnd-game-core
npx tsc --noEmit
```

## Boundaries

Do not import `$lib`, Svelte, `multiplayer-framework`, or `shared-ui` from this package. Root `eslint.config.js` enforces that on `packages/dnd-game-core/src/**`.
