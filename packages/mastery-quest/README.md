# Mastery Quest (AI teaching game)

AI-powered multiplayer learning race built on the monorepo `multiplayer-framework`. An AI Teacher provides adaptive, per-student instruction toward mastery of a configurable topic. Students compete to be the first to achieve overall mastery across a set of AI-generated sub-skills.

Workspace package: `mastery-quest` (`packages/mastery-quest`). Pure domain logic lives in `packages/mastery-quest-core`. Production Workers: `mastery-quest` (Pages) and `mastery-quest-session`.

## Development

```bash
# From repo root — run all four for full play (hosting needs account SSO):

# 1) Account platform (port 5191) — REQUIRED for host sign-in / Configure
npm run dev:wrangler -w account-platform

# 2) Shared game state (port 8787) — strongly consistent blobs for ACTIVE games
npm run dev:websocket

# 3) Session worker (LLM + per-student WebSocket, port 8790)
npm run dev:mastery-quest-session

# 4) Pages app (auth + lobby + game UI), Wrangler on 5178 proxies to Vite on 5179
npm run dev:wrangler -w mastery-quest
# Open http://localhost:5178 (not 5179 — auth/KV bindings are on the Wrangler port)
```

Default ports: account `5191`, framework worker `8787`, session worker `8790`, **Mastery Quest app `http://localhost:5178`**. The Pages app saves game state to `MQ_KV` and the session worker reads it; if the shared worker is unreachable you may see `loadGame_shared_unreachable` once, then `loadGame_ok` with `source: kv`.

**Hosting vs joining:** Only the **host** must sign in with a **verified email** (magic link). Students join with a display name only — no account needed. Phase 1 (`REQUIRE_PAID_SUBSCRIPTION=false`) treats a verified email as enough to host.

**Local sign-in:** Configure / host flows redirect to the account app at `http://localhost:5191`. If that process is not running you get `ERR_CONNECTION_REFUSED` on `:5191`. Without `RESEND_API_KEY`, the account app shows a one-time **Complete sign-in** link on the page. `/configure` and `POST /api/game/new` still reject unauthenticated requests server-side. Use the same `SESSION_SIGNING_SECRET` in root `.dev.vars` for both apps. Local `AUTH_KV` is the simulated store at `.wrangler/local-sso/v3` (`wrangler pages dev --persist-to` adds `v3`; Vite reads that same directory). Restart both apps after changing it, then sign in again.

Wrangler reads `.dev.vars` from **this package directory** (next to `wrangler.toml`), not only the repo root. Create a symlink `packages/mastery-quest/.dev.vars` → `../../.dev.vars` (and the same for `account-platform`), which must contain:

```bash
SESSION_SIGNING_SECRET=your-random-secret-at-least-32-chars
```

Generate one with `openssl rand -hex 32`. Without it, auth returns `SESSION_SIGNING_SECRET not configured`.

A game starts automatically when **every** player slot is filled. The host can also start manually from the lobby before all slots are claimed.

## Game Lifecycle

```
PENDING   →  host creates game; students join lobby; host can start manually
ACTIVE    →  students are being taught; AI Teacher turn loop running per-student
COMPLETED →  first student achieves overall mastery (others may continue until all leave)
```

If all students disconnect before anyone achieves mastery, the student with the highest `overallMastery` is declared winner and status transitions to `COMPLETED`.

## Teacher Turn Pipeline

Each student has an independent `TurnDebounce` queue (no student blocks another). When a student submits an answer or question, a three-phase pipeline runs:

1. **Evaluation** (`evaluationPhase.ts`) — fast structured-JSON LLM call (Zod-validated). Returns `masteryDelta`, `subSkillId`, `correct`, `misconception`, and optionally `triggerBroadcast` / `shouldGenerateImage`.
2. **Response** (`responsePhase.ts`) — streaming narrative sent to that student's WebSocket (+ observers). If `triggerBroadcast`, also generates a short class-wide explanation sent to all students.
3. **Mastery Sync** (`masteryPhase.ts`) — deterministic TypeScript. Applies `masteryDelta`, checks threshold crossings, advances `currentSubSkillId`, emits `subSkillMastered` / `studentMastered` events, saves the game. **No LLM call** — see ADR-0001 and AGENTS.md.

**Critical rule:** mastery percentages are updated **only** from Zod-validated Phase 1 JSON. Never parse narrative text to infer scores. If evaluation quality is wrong, fix `worker/prompts/evaluationPrompts.ts`.

## Sub-Skill Generation

Before creating a game, the host can auto-generate sub-skills:

1. Host enters a topic → clicks "Generate Sub-Skills"
2. Pages app proxies `POST /api/sub-skills/generate` to the session worker `POST /generate-sub-skills`
3. Session worker makes a single non-streaming LLM call, returns 3–9 ordered `SubSkill[]`
4. Host edits, reorders, or removes sub-skills in the preview panel
5. Host confirms and submits → `POST /api/game/new` with topic + `subSkills[]`

Eight curated topics are pre-defined in `mastery-quest-core/src/topics.ts` and skip the LLM call entirely (still editable).

## Game state retention

Old game data is removed from `MQ_KV` on expiry:

| Status                           | Retention                     |
| -------------------------------- | ----------------------------- |
| `PENDING` (lobby, never started) | 24 hours from `createdAt`     |
| `ACTIVE`                         | 24 hours since `lastUpdateAt` |
| `COMPLETED`                      | 1 hour (best-effort cleanup)  |

## Deployment

Mastery Quest is **two production deployables**:

| Deployable         | Cloudflare product               | What it runs                                             |
| ------------------ | -------------------------------- | -------------------------------------------------------- |
| **Pages client**   | `mastery-quest` (Pages)          | SvelteKit app: auth, lobby, configure, game UI           |
| **Session worker** | `mastery-quest-session` (Worker) | LLM teacher turns, per-student WebSocket, concept images |

A **git push only updates the Pages client**. The session worker must be deployed separately when its code changes.

### Commands (from monorepo root)

```bash
# Pages client (auth, lobby, UI)
npm run deploy -w mastery-quest

# Session worker (LLM + WebSocket + concept images)
npm run deploy:mastery-quest-session
```

### What to deploy when

| You changed…                                          | Deploy                                               |
| ----------------------------------------------------- | ---------------------------------------------------- |
| Svelte UI, routes, client-only code                   | **Pages** only                                       |
| `worker/` (DO, prompts, image generation)             | **Session worker**                                   |
| `packages/mastery-quest-core/` (types, mastery logic) | **Both** — session worker imports game-core directly |
| `packages/multiplayer-framework` worker               | **`npm run deploy:worker`** from repo root           |

### Production URLs

- Pages: `https://mastery-quest.barrybecker4.org` (after Pages project + custom domain exist; do not confuse with unrelated `mastery-quest.pages.dev` hosts)
- Session worker: `https://mastery-quest-session.barrybecker4.workers.dev` (see `SESSION_WORKER_URL` in wrangler configs)

## Configuration

| Env / binding                        | Where                  | Purpose                                                                              |
| ------------------------------------ | ---------------------- | ------------------------------------------------------------------------------------ |
| `MQ_KV`                              | Pages + session worker | Game state, open games list                                                          |
| `AUTH_KV`                            | Pages + session worker | Shared accounts (magic-link auth); same namespace id as other games that share login |
| `SESSION_SIGNING_SECRET`             | Pages                  | Signs session cookies (required for host auth)                                       |
| `RESEND_API_KEY` / `AUTH_FROM_EMAIL` | Pages                  | Magic-link email (Resend); without it, link appears on-page                          |
| `AUTH_APP_BASE_URL`                  | Pages                  | Production origin `https://mastery-quest.barrybecker4.org` so session cookies are Secure |
| `REQUIRE_PAID_SUBSCRIPTION`          | Pages                  | `true` when billing is required; `false` = verified email can host (Phase 1 default) |
| `SESSION_WORKER_URL`                 | Pages                  | URL of the session worker (`http://127.0.0.1:8790` locally)                          |
| `SHARED_STATE_WORKER_URL`            | Session worker         | Framework worker for `/state`                                                        |
| `AI`                                 | Session worker         | Workers AI binding (evaluation + response models + image generation)                 |
| `CONCEPT_IMAGES`                     | Session worker         | R2 bucket for generated concept diagrams                                             |
| `SESSION_PUBLIC_URL`                 | Session worker         | Public HTTP origin for concept image URLs                                            |
| `LLM_PROVIDER`                       | Session worker         | `workers-ai` (default)                                                               |
| `WORKERS_AI_MAIN_MODEL`              | Session worker         | Teacher response model (default: `llama-3.3-70b-instruct-fp8-fast`)                  |
| `WORKERS_AI_EVAL_MODEL`              | Session worker         | Evaluation JSON model (default: `llama-3.1-8b-instruct-fast`)                        |
| `WORKERS_AI_MAIN_MAX_TOKENS`         | Session worker         | Max tokens for teacher response (default: `1024`; production: `2048`)                |
| `ANTHROPIC_API_KEY`                  | Session worker         | When using Claude instead of Workers AI                                              |

Workers AI uses the `[ai]` binding in `worker/wrangler.toml` (remote inference in local dev). No separate API key is needed on your Cloudflare account beyond normal Workers AI limits.

## Concept images

When the evaluation phase sets `shouldGenerateImage: true`, the session worker generates an educational diagram using `@cf/black-forest-labs/flux-1-schnell`, stores the JPEG in R2 (`CONCEPT_IMAGES`), and sends a `conceptImage` WebSocket message with the URL to the student and all observers. Image generation is fire-and-forget — it does not block the teacher turn.

Images can be disabled per-classroom (configure page) or globally by not binding `CONCEPT_IMAGES`.

## Architecture reference

- `packages/mastery-quest-core/` — pure types, mastery logic, visibility filters, leaderboard, curated topics
- `packages/mastery-quest/worker/` — session Durable Object, 3-phase teacher turn pipeline, LLM providers, prompts
- `packages/mastery-quest/src/` — SvelteKit Pages app (routes, UI components, auth, API)
- `CONTEXT.md` — domain glossary (ubiquitous language)
- `AGENTS.md` — rules for AI coding agents (LLM-only mastery state, observer isolation, per-student concurrency)
- `docs/adr/0001-llm-only-mastery-state.md` — ADR for the structured evaluation architecture

## License

AGPL-3.0-only.
