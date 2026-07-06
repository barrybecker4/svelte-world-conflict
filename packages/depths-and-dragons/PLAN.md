# Depths & Dragons (AI game master) — Living Plan

## Status

v1 implementation in progress — see checkboxes below.

## v1 MVP checklist

### Scaffold

- [x] Package scaffold (`package.json`, `wrangler.toml`, SvelteKit config, app shell)
- [x] Root `package.json` build + `deploy:depths-session` script

### Data & Types

- [x] `src/lib/game/types.ts` — CharacterSheet, EventLog, ChatMessage, Scenario, DndGameState
- [x] Zod schemas in `bookkeeping.ts` / `sheetUpdates.ts`
- [x] Starter scenario `data/scenarios/sunless-citadel.json`

### RAG

- [x] `scripts/ingest-srd.ts` — chunk + embed pipeline
- [x] `dnd-game-core/data/srd/chunks.json` — committed dev stub (4 chunks)
- [x] `dnd-game-core/data/srd/raw/` — SRD excerpt + gitignored full `srd-5.2.md` export
- [x] `worker/rag/query.ts` — Vectorize query + metadata hydration
- [ ] Full SRD 5.2 Vectorize ingested in production (`ingest:srd` → `embed:srd` → `upload:srd`)

### LLM

- [x] `worker/llm/types.ts` — LLMProvider interface
- [x] `worker/llm/WorkersAIProvider.ts` (default)
- [x] `worker/llm/ClaudeProvider.ts`
- [x] `worker/llm/OpenAIProvider.ts`
- [x] `worker/llm/GeminiProvider.ts`
- [x] `worker/llm/index.ts` — factory by `env.LLM_PROVIDER`

### Durable Object & Worker

- [x] `worker/DndSessionDO.ts` — WS, debounce, three-call turn pipeline (beat plan → narrative → bookkeeping), pause/resume
- [x] `worker/index.ts` — routes `/websocket`, `/notify`
- [x] `worker/wrangler.toml` — DndSessionDO, DND_KV, RULES_INDEX, AI binding

### Image (v1 stub)

- [x] `worker/image/` — interface + stub provider (live Flux in v2)

### Pages API

- [x] `api/game/new`, `get`, `join`, `start`, `pause`, `resume`, `player-event`
- [x] `api/games/open`, `api/feedback`
- [x] `GameStorage.ts` on `DND_KV` + SharedGameStateDO

### Client

- [x] `GameWebSocketClient.ts`, `useDndSession.ts`
- [x] Game page + lobby UI

### Tests

- [x] Bookkeeping, compressed log, debounce unit tests

### Docs

- [x] README, ATTRIBUTION.md, CLAUDE.md update

## v2 backlog

- [ ] Image generation (Workers AI Flux) with `<IMAGE>` tag pipeline live
- [x] 3 bundled scenarios (Sunless Citadel, Crypt of the Ember King, Forge of Fury); scenario picker polish optional
- [x] Dice tool as server-resolved function call
- [x] Scenario objectives (primary + subquests), success/failure epilogues, `COMPLETED` status
- [x] Lore pack RAG via `lorePackId` + `LORE_INDEX` (bundled markdown → Vectorize)

## v3 backlog

- [ ] BYO scenario upload → Vectorize at game-create (after bundled lore RAG)
- [ ] Token-by-token rendering polish, typing indicators
- [x] Dice Theater panel (server roll log + animated d20s)
- [ ] Combat tracker panel

## Structured turns

Completed (2026-05-27). LLM `PlayerBeatPlan` + narrative + `BookkeepingDiff`; server validation via Zod and `bookkeepingPolicy`. Architecture and log phases: [docs/STRUCTURED-TURNS-PLAN.md](docs/STRUCTURED-TURNS-PLAN.md).

## Known issues / risks

- Workers AI narrative quality below Claude Sonnet; set `LLM_PROVIDER=claude` for production DM quality.
- Beat-plan movement must include structured `movement` (or client map `movementIntent`); typed chat alone does not move the party (`movement_beat_plan_missing` / `movement_client_intent_ignored` in session logs when omitted).
- Vectorize indexes (`dnd-rules-index`, `dnd-lore-index`) must be created and ingested before semantic RAG works in production.
- Concurrent debounce: messages during in-flight LLM call queue for next batch — covered by unit tests.

## Decision log

- **2026-05-30** — **Structured turns migration completed:** removed NL fallbacks (level-transition text match, party regroup regex, combat intent regex, spell-slot message guard, dead compass movement code). Fail-closed: only beat-plan JSON + map UI `movementIntent`. Beat-plan validation retries once then broadcasts `sessionWorkerWarning` with codes.
- **2026-05-29** — **AGENTS.md fail-fast cleanup:** removed movement NL fallback, spell-slot repair on load, sceneText level-transition repair, and freeform map sceneContext inference. Movement only via beat-plan JSON or client `movementIntent`; fix prompts/validation when LLM omits fields.
- **2026-05-27** — **Structured turns shipped:** three LLM calls per beat (`PlayerBeatPlan` → narrative → `BookkeepingDiff`). Mechanics from validated JSON; removed NL repair/infer layers (`inferMapUpdate`, `deriveOnDemandRolls`, bookkeeping repair passes). `enforceBookkeepingPolicy` is the primary post-bookkeeping gate; structured roll merges (`combatDefeatSync`, `pcDamageSync`) run after policy. `DND_SKIP_BEAT_PLAN=true` skips beat-plan LLM for emergencies only.
- **2026-05-27** — **Map UI movement metadata:** exploration compass / level-transition buttons attach `movementIntent` on chat messages so the server applies travel without parsing “go toward …” prose.
- **2026-05-20** — Public brand **Depths & Dragons** (unofficial; not WotC). Package/workspace `depths-and-dragons`; Workers `depths-and-dragons` / `depths-and-dragons-session`; lobby id `depths-and-dragons`. In-app legal footer + `static/ATTRIBUTION.md`.
- **2026-05-16** — Initial scaffold (was `dungeons-and-dragons`); types prefixed `Dnd`; KV binding `DND_KV`.
- **2026-05-16** — Rules corpus: D&D 5e SRD (CC-BY 4.0), not copyrighted AD&D text.
- **2026-05-16** — Separate session worker for WebSocket + LLM; game blob on shared framework `SharedGameStateDO`. (Production worker renamed to `depths-and-dragons-session` in 2026-05-20 rebrand.)
- **2026-05-16** — Default LLM: Workers AI; embeddings: Workers AI bge-m3.

## Operational notes

Game state retention: 24h for PENDING/ACTIVE (abandoned), 14 days for explicitly PAUSED, immediate for COMPLETED. Pruning on open-games list, game load, and `POST /api/admin/cleanup` (use `SERVICE_AUTH_SECRET` + `X-Service-Auth` in production).

| Variable                  | Purpose                                                                                     |
| ------------------------- | ------------------------------------------------------------------------------------------- |
| `DND_KV`                  | Lobby, pending games, log snapshots, stats                                                  |
| `RULES_INDEX`             | Vectorize index for SRD RAG                                                                 |
| `LORE_INDEX`              | Vectorize index for scenario lore RAG (metadata `lorePackId`)                               |
| `LLM_PROVIDER`            | `workers-ai` \| `claude` \| `openai` \| `gemini`                                            |
| `DND_SKIP_BEAT_PLAN`      | Session worker: `"true"` skips pre-turn PlayerBeatPlan LLM (empty plan; dev emergency only) |
| `EMBEDDING_PROVIDER`      | `workers-ai` (default)                                                                      |
| `SHARED_STATE_WORKER_URL` | Framework worker HTTP base for `/state`                                                     |
| `SESSION_WORKER_URL`      | This package's session worker (WebSocket)                                                   |

```bash
npm run dev -w depths-and-dragons
npm run dev:wrangler -w depths-and-dragons   # Pages + local KV
npm run deploy:worker -w depths-and-dragons  # session worker
npm run ingest:srd -w depths-and-dragons     # chunk SRD (full if raw/srd-5.2.md present)
npm run embed:srd -w depths-and-dragons      # embed chunks (needs CLOUDFLARE_API_TOKEN)
npm run upload:srd -w depths-and-dragons       # shard + vectorize insert dnd-rules-index
npm run ingest:lore -w depths-and-dragons    # chunk scenario lore
npm run embed:lore -w depths-and-dragons     # embed lore (needs CLOUDFLARE_API_TOKEN)
```
