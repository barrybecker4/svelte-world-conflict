# Depths & Dragons (AI game master)

Unofficial async multiplayer fantasy adventures with an AI game master, built on the monorepo `multiplayer-framework`. Uses the **D&D 5e System Reference Document (SRD)** under CC-BY 4.0 — not affiliated with Wizards of the Coast. See [static/ATTRIBUTION.md](./static/ATTRIBUTION.md).

Workspace package: `depths-and-dragons` (`packages/depths-and-dragons`). Production Workers: `depths-and-dragons` (Pages) and `depths-and-dragons-session`.

The game uses the Anthropi API which costs real money. Check remaining balance at https://platform.claude.com/dashboard.

## Development

```bash
# From repo root — run all four for full play (hosting needs account SSO + shared state + session):

# 1) Account platform (port 5191) — REQUIRED for host sign-in / Configure new game
npm run dev:wrangler -w account-platform

# 2) Shared game state (port 8787) — strongly consistent blobs for ACTIVE games
npm run dev:websocket

# 3) Session worker (LLM + per-game WebSocket, port 8788)
npm run dev:depths-session

# 4) Pages app (auth + lobby), Wrangler on 5177 proxies to Vite on 5176
npm run dev:wrangler -w depths-and-dragons
# Open http://localhost:5177 only (not 5176 — auth/KV bindings are on the Wrangler port)
```

Default ports: account `5191`, framework worker `8787`, session worker `8788`, **Depths app `http://localhost:5177`**. If `dev:websocket` is not running, the Pages app still saves ACTIVE games to `DND_KV` and the session worker reads that copy (you may see `loadGame_shared_miss` once, then `loadGame_ok` with `source: kv`).

**Hosting vs joining:** Only the **host** must sign in with a **verified email** (magic link). Guests join with a display name only — no account. Phase 1 (`REQUIRE_PAID_SUBSCRIPTION=false`) treats a verified email as enough to host; Stripe is optional until you enable paid hosting.

**Local sign-in:** Configure / host flows redirect to the account app at `http://localhost:5191`. If that process is not running you get `ERR_CONNECTION_REFUSED` on `:5191`. Without `RESEND_API_KEY`, the account app shows a one-time **Complete sign-in** link on the page (no email). `/configure` and `POST /api/game/new` reject unauthenticated requests server-side. Use the same `SESSION_SIGNING_SECRET` in root `.dev.vars` for both apps; local `AUTH_KV` is shared via `--persist-to ../../.wrangler/local-sso`.

Wrangler reads `.dev.vars` from **this package directory** (next to `wrangler.toml`), not only the repo root. This repo uses a symlink `packages/depths-and-dragons/.dev.vars` → `../../.dev.vars` (and the same for `account-platform`).

That file must include:

```bash
SESSION_SIGNING_SECRET=your-random-secret-at-least-32-chars
```

Generate one with `openssl rand -hex 32`. Without it, “Complete sign-in” returns `SESSION_SIGNING_SECRET not configured`. See the root `.env.example` for other optional vars.

A new game starts automatically when **every** player slot is filled (e.g. 2/2 if you chose 2 players, not 2/6). The host waiting room polls for that transition if WebSocket events are missed.

## Game state retention

Old game data is removed from `DND_KV`, the shared game-state worker, and R2 scene images (`SCENE_IMAGES` on the session worker):

| Status                           | Retention                     |
| -------------------------------- | ----------------------------- |
| `PENDING` (lobby never started)  | 24 hours from `createdAt`     |
| `ACTIVE` (not explicitly paused) | 24 hours since `lastUpdateAt` |
| `PAUSED` (explicit pause)        | 14 days since `lastUpdateAt`  |
| `COMPLETED`                      | removed immediately           |

Pruning runs in the background when listing open games (`GET /api/games/open` returns immediately; expired games are deleted asynchronously), when loading a game (`GET /api/game/:id`), and via `POST /api/admin/cleanup?dryRun=true`. In production, set `SERVICE_AUTH_SECRET` and send `X-Service-Auth` on admin and internal routes; without the secret, those routes are denied outside local dev. Per-game session Durable Objects may remain until Cloudflare evicts idle instances; they hold no persistent game blobs.

## Deployment

Depths & Dragons is **two production deployables**, unlike most monorepo games (which are only a Pages app plus the shared multiplayer worker).

| Deployable         | Cloudflare product                    | What it runs                                        |
| ------------------ | ------------------------------------- | --------------------------------------------------- |
| **Pages client**   | `depths-and-dragons` (Pages)          | SvelteKit app: auth, lobby, game UI                 |
| **Session worker** | `depths-and-dragons-session` (Worker) | LLM DM turns, per-game WebSocket, scene images, RAG |

If your Pages project is connected to Git (like World Conflict), a **git push only updates the client**. The session worker is **never** deployed by the Pages build — you must deploy it separately when its code changes.

### Prerequisites

1. `npx wrangler login` (OAuth). For deploy, **do not** leave `CLOUDFLARE_API_TOKEN` set in the shell unless it has full Workers permissions — it overrides login and often causes auth errors. See `.env` comment in this package.
2. Vectorize indexes `dnd-rules-index` and `dnd-lore-index` must exist before the session worker deploy (create with `npx wrangler vectorize create …`; see [SRD ingest](#srd-ingest) and [Scenario lore RAG](#scenario-lore-rag)).

### Commands (from monorepo root)

```bash
# Pages client (auth, lobby, UI)
npm run deploy -w depths-and-dragons

# Session worker (LLM + game WebSocket + scene images)
npm run deploy:depths-session
```

`deploy:depths-session` uses `packages/depths-and-dragons/worker/wrangler.toml`. Do **not** run `wrangler deploy` from `packages/depths-and-dragons/` — that directory is the **Pages** project and will fail with “Missing entry-point”.

### What to deploy when

| You changed…                                        | Deploy                                                                 |
| --------------------------------------------------- | ---------------------------------------------------------------------- |
| Svelte UI, routes, client-only code                 | **Pages** only (or git push if Pages CI is connected)                  |
| `worker/` (`DndSessionDO`, prompts, RAG, images)    | **Session worker**                                                     |
| `src/lib/game/` (map, movement, bookkeeping, types) | **Both** — the session worker imports shared game logic from `src/lib` |
| `packages/multiplayer-framework` worker             | **`npm run deploy:worker`** from repo root (shared by all games; rare) |

### Production URLs

- Pages: `https://depths-and-dragons.barrybecker4.org` (legacy `https://depths-and-dragons.pages.dev`)
- Session worker: `https://depths-and-dragons-session.barrybecker4.workers.dev` (see `SESSION_WORKER_URL` in `wrangler.toml`)

After deploy, hard-refresh the browser so the new client bundle loads.

## Configuration

| Env / binding                        | Purpose                                                                                                                                                                         |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DND_KV`                             | Lobby, paused games, stats                                                                                                                                                      |
| `AUTH_KV`                            | Shared accounts (magic-link auth, entitlements); same namespace id across games that share login                                                                                |
| `SESSION_SIGNING_SECRET`             | Signs session cookies (required for auth)                                                                                                                                       |
| `RESEND_API_KEY` / `AUTH_FROM_EMAIL` | Magic-link email (Resend)                                                                                                                                                       |
| `AUTH_APP_BASE_URL`                  | Optional canonical origin for verify links (custom domain). If unset, links use the request host; local default in code is `http://localhost:5177` only for localhost requests. |
| `REQUIRE_PAID_SUBSCRIPTION`          | `true` when Stripe billing is enabled; `false` = verified email can host (Phase 1)                                                                                              |
| `STRIPE_*`                           | Checkout + webhook when billing is enabled                                                                                                                                      |
| `SERVICE_AUTH_SECRET`                | Optional HMAC header for session worker `/notify` and `/resume`                                                                                                                 |
| `ENTITLEMENT_ALLOWLIST_EMAILS`       | Comma-separated emails with full access (founder bypass)                                                                                                                        |
| `RAG_MODE`                           | `keyword` (local default; no embed) or `vectorize` (embed + Vectorize when bound)                                                                                               |
| `RULES_INDEX`                        | Vectorize index for SRD RAG (required for semantic rules RAG when `RAG_MODE=vectorize`)                                                                                         |
| `LORE_INDEX`                         | Vectorize index for scenario lore RAG (filtered by `lorePackId` metadata)                                                                                                       |
| `LLM_PROVIDER`                       | `workers-ai` (default), `claude`, `openai`, `gemini`                                                                                                                            |
| `DND_SKIP_BEAT_PLAN`                 | Session worker only: set to `true` to skip the pre-turn **PlayerBeatPlan** LLM (empty plan). Use for debugging only; movement/dice/party then rely on fallbacks or bookkeeping. |
| `WORKERS_AI_NARRATIVE_MODEL`         | Local/default: `@cf/meta/llama-3.1-8b-instruct-fast`; production deploy: `llama-3.3-70b-instruct-fp8-fast` ([catalog](https://developers.cloudflare.com/workers-ai/models/))    |
| `WORKERS_AI_NARRATIVE_MAX_TOKENS`    | Local/default: `1024`; production: `2048`                                                                                                                                       |
| `WORKERS_AI_STRUCTURED_MODEL`        | `@cf/meta/llama-3.1-8b-instruct-fast` (PlayerBeatPlan + bookkeeping JSON)                                                                                                       |
| `PAGES_APP_URL`                      | Session worker: Pages origin for PC portrait fetches (consistent scene art)                                                                                                     |
| `WORKERS_AI_SCENE_IMAGE_MODEL`       | Session worker: Flux 2 model for consistent scene art (default `flux-2-klein-4b`)                                                                                               |
| `WORKERS_AI_SCENE_IMAGE_GUIDANCE`    | Session worker: Flux Klein guidance scale (default `3.5`)                                                                                                                       |
| `SHARED_STATE_WORKER_URL`            | Framework worker for `/state`                                                                                                                                                   |
| `ANTHROPIC_API_KEY` etc.             | When using non-Workers-AI providers                                                                                                                                             |

Workers AI uses the `[ai]` binding in `worker/wrangler.toml` (remote inference in local dev). No separate API key is required on your Cloudflare account beyond normal Workers AI billing/limits.

## Turn pipeline and dice

Each debounced player batch runs **three LLM calls** on the session worker (see [docs/STRUCTURED-TURNS-PLAN.md](./docs/STRUCTURED-TURNS-PLAN.md)):

1. **PlayerBeatPlan** (structured) — movement steps, roll plan, party split/regroup, spell casts
2. **Narrative** (streamed) — GM prose; receives validated movement and **SERVER ROLLS**
3. **Bookkeeping** (structured) — sheet/map/events deltas; filtered by `bookkeepingPolicy` against the beat plan

**Dice:** The beat-plan LLM lists rolls in `plan.rolls`; the server resolves them with `crypto.getRandomValues` (`resolveRollsFromPlan`) before narrative generation. Results are injected as **SERVER ROLLS** in the narrative prompt and broadcast to clients as structured **Dice Theater** entries (animated d20 log with actor names, crit/fumble flair) via `rollsResolved` before narrative streaming. History is capped on `game.dnd.rollTheater`. **OOC-only** beats skip the beat-plan call and typically emit no rolls. Modifier accuracy uses class-based defaults until sheets track proficiency explicitly. Advantage/disadvantage, NPC-initiated rolls, and player `/roll` are not implemented yet.

**Map travel:** Compass and level-transition buttons on the exploration map send structured `movementIntent` with the action message. Typed chat alone does not move the party — the beat-plan LLM must emit `movement` JSON, or the map UI must attach `movementIntent`. When movement is missing, clients receive a `sessionWorkerWarning`.

Session logs (`LOG_LEVEL=INFO` locally): `beat_plan_done`, `beat_plan_validation`, `beat_plan_validation_final`, `door_states_applied_from_beat_plan`, `door_states_merged_from_checks`, `door_states_gated_on_roll`, `rolls_resolved`, `movement_client_intent`, `movement_beat_plan_missing`, `movement_blocked`, `movement_client_intent_ignored`, `spell_slot_use_stripped`, `party_regroup_stripped`, `blueprint_movement_stripped`, `bookkeeping_validation`.

When map and narrative diverge, filter worker logs by `gameId` and check (in order): `beat_plan_validation` / `beat_plan_validation_final` (missing `doorStates` or `movement`), `door_states_merged_from_checks` (server backfill from successful check), `door_states_gated_on_roll`, `movement_beat_plan_missing`, `movement_blocked`, `bookkeeping_validation` (`door_state*` codes).

## Scene images

When the game master emits an `<IMAGE>` tag, the session worker builds a prompt (`worker/buildSceneImagePrompt.ts`) and stores the JPEG in R2 (`SCENE_IMAGES`, `SESSION_PUBLIC_URL`). Final Flux prompts include authoritative location and lighting from the exploration map (so underground rooms do not get open sky or moon) and per-room visual notes when the party returns to a mapped room. The DM system prompt instructs narration and `<IMAGE>` tags to stay aligned with the same map context.

**Host options** (configure page, fixed at game creation on `game.dnd`):

| Option                         | Default       | Behavior                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------ | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Consistent character art       | off           | **On:** `@cf/black-forest-labs/flux-2-klein-4b` with up to 4 reference images. Each PC and creature gets a dedicated reference sheet on first `<IMAGE>` appearance (stored in R2 at `images/{gameId}/refs/{entityId}.jpeg`), then reused for later scenes. PCs fall back to static `full.webp` only until their reference sheet exists. **Off:** `@cf/black-forest-labs/flux-1-schnell` (text + `visualRegistry` only). |
| Large scene images (1024×1024) | off (512×512) | Output size for the Flux 2 path only; Schnell does not expose width/height in the Workers AI API today.                                                                                                                                                                                                                                                                                                                 |

Session worker env: optional `WORKERS_AI_SCENE_IMAGE_MODEL` (default `flux-2-klein-4b`), optional `WORKERS_AI_SCENE_IMAGE_GUIDANCE` (default `3.5`). PC portraits for consistent art load from the **`CHARACTER_PORTRAITS` assets binding** (`static/characters` in the session worker) so local dev works without HTTP to the Pages app—Wrangler cannot reach `127.0.0.1:5177` from inside the worker. `PAGES_APP_URL` is a fallback for production. Restart `npm run dev:depths-session` after changing worker config.

PCs are seeded in `visualRegistry` as `pc-{slot}` at game start. With consistent art enabled, present PCs and matched creatures use dedicated reference sheets as Flux input images once generated; bookkeeping appearance changes clear the stored ref and regenerate on the next scene.

## SRD ingest

The AI game master grounds rulings in the **D&D 5e System Reference Document (SRD 5.2)** — CC-BY 4.0 text from Wizards of the Coast (not proprietary rulebooks outside the SRD). On each turn the session worker builds a short query from recent events and player messages, retrieves the most relevant SRD passages, and injects them into the narrative prompt under `RELEVANT RULES` (see `worker/rag/query.ts` and `worker/prompts.ts`).

**What `npm run ingest:srd` does**

1. Reads SRD markdown from `packages/dnd-game-core/data/srd/raw/` — prefers `srd-5.2.md` (gitignored full export), else `srd.md`, else committed `sample.md`.
2. Chunks by markdown headings (`chunkMarkdownSrd`) for full SRD, or by paragraph for the dev stub.
3. Writes `chunks.full.json` (gitignored) for full ingest, or updates committed `chunks.json` for dev stub.
4. Emits gitignored `scripts/srd-vectorize.ndjson` for Cloudflare **Vectorize** (`RULES_INDEX`).

At runtime, production `queryRules` embeds the query and retrieves from Vectorize; snippet **text** is hydrated from Vectorize `metadata.text` (full corpus) with fallback to committed `chunks.json` (dev stub). Local default `RAG_MODE=keyword` searches the stub only.

**Local dev (default)**

```bash
npm run ingest:srd -w depths-and-dragons -- --dev
```

Uses `sample.md` → committed `chunks.json` (4 chunks). Without `--dev`, ingest uses `srd-5.2.md` when present locally.

**Production Vectorize**

```bash
# Place full export at packages/dnd-game-core/data/srd/raw/srd-5.2.md (see raw/README.md)
npm run ingest:srd -w depths-and-dragons
CLOUDFLARE_API_TOKEN=... npm run embed:srd -w depths-and-dragons
npm run upload:srd -w depths-and-dragons
```

Create the index once if needed:

```bash
npx wrangler vectorize create dnd-rules-index --dimensions=1024 --metric=cosine
```

`upload:srd` shards NDJSON at 5000 vectors per file (Cloudflare limit). To replace a stub-only index, delete and recreate the index before upload. Wire `RULES_INDEX` in `worker/wrangler.toml` and set `RAG_MODE=vectorize` in production.

## Scenario lore RAG

Each bundled scenario has a `lorePackId` and original lore markdown under `packages/dnd-game-core/data/lore/{packId}/raw/`. On each DM turn the worker retrieves lore snippets (keyword search locally, Vectorize in production) and injects them as `RELEVANT LORE` alongside SRD rules. Scenario **objectives** (primary + optional subquests) guide narration; completing the primary objective or a failure condition triggers an epilogue and sets `COMPLETED`.

**Local dev**

```bash
npm run ingest:lore -w depths-and-dragons
```

**Production Vectorize**

```bash
npx wrangler vectorize create dnd-lore-index --dimensions=1024 --metric=cosine
CLOUDFLARE_API_TOKEN=... npm run embed:lore -w depths-and-dragons
npx wrangler vectorize insert dnd-lore-index --file=packages/depths-and-dragons/scripts/lore-vectorize.ndjson
```

Wire `LORE_INDEX` in `worker/wrangler.toml` (production). Lore chunks use metadata `lorePackId` matching the scenario id.

## Static map bank (blueprint scenarios)

Blueprint scenarios load pre-authored maps from `packages/dnd-game-core/data/maps/<scenario-id>/`. Each level has variants `a`–`d` listed in **`manifest.json`** (source of truth for which variants exist). Runtime code imports tile blueprints from `variant-{a-d}.ts` via `mapVariantRegistry.ts` in game-core.

| Command                                               | Purpose                                                                                                              |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `npm run validate:maps -w depths-and-dragons`         | CI check: constraints, variant pools, tile grids (also runs before `npm test`)                                       |
| `npm run generate:map-variants -w depths-and-dragons` | Regenerate procedural/derived variants and refresh the registry                                                      |
| `npm run export:maps -w depths-and-dragons`           | Re-bake **Sunless Citadel variant-a** tiles after editing hand-authored `variant-a.ts` (fails fast on layout errors) |
| `npm run generate:map-tileset -w depths-and-dragons`  | Regenerate parchment WebP tile sprites                                                                               |

**Sunless Citadel** variant-a is hand-curated (`variant-a.ts` + `export:maps`). Variants b–d reuse variant-a room geometry and entities with mirrored layouts, then bake tiles. **Forge** and **Crypt** variant-a are generated once; b–d derive from that layout the same way.

Do not edit `mapVariantRegistry.ts` or generated `variant-b.ts`…`variant-d.ts` by hand—change constraints or run the generator. Production requires a static bank (`ALLOW_PROCEDURAL_MAP_FALLBACK` is for tests only).

See [PLAN.md](./PLAN.md) for roadmap and checklists.

## License

AGPL-3.0-only. SRD content is CC-BY 4.0 — see [static/ATTRIBUTION.md](./static/ATTRIBUTION.md).
