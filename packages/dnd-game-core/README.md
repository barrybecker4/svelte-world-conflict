# @dnd/game-core

Pure D&D rules, types, and mechanics for **Depths & Dragons**. No Svelte, no Cloudflare Workers, no LLM calls.

Consumed as **TypeScript source** by:

- `packages/depths-and-dragons` (SvelteKit app + session worker via `wrangler` / Vite)

There is no `dist` build step; bundlers resolve this package directly.

## Layout

| Path | Contents |
|------|----------|
| `src/` | Game logic (dice, sheets, turns, maps, scenarios, bookkeeping, …) |
| `data/scenarios/` | Scenario JSON + level-constraint files |
| `data/maps/` | Authored blueprint variants (`variant-a`–`d`) and baked tile JSON |

SRD and lore RAG data stay in `depths-and-dragons` (`src/lib/data/srd`, `src/lib/data/lore`).

## Imports

```ts
import type { GameRecord } from '@dnd/game-core/types';
import { resolveDifficulty } from '@dnd/game-core/difficulty';
```

Subpath imports match files under `src/` (see `package.json` `exports`).

## Tests

Vitest is configured in `depths-and-dragons` and includes this package’s co-located tests:

```bash
# All depths + game-core tests (from repo root)
npm run test -w depths-and-dragons

# Game-core only
cd packages/depths-and-dragons
npx vitest run ../dnd-game-core/src
```

Map validation (`validate:maps`) runs as part of `npm run test -w depths-and-dragons` and reads `data/maps/` here.

## Typecheck

```bash
cd packages/dnd-game-core
npx tsc --noEmit
```

## Boundaries

Do not import `$lib`, Svelte, `multiplayer-framework`, or `shared-ui` from this package. Root `eslint.config.js` enforces that on `packages/dnd-game-core/src/**`.

