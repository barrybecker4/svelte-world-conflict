# Into the Singularity

## Game Design Document - v1.0

A multiplayer grand strategy economic simulation where players navigate their companies through the most transformative decades in human history, including a potential transition to a Bitcoin standard.

---

## Document Index

| Document                                            | Contents                                                 |
| --------------------------------------------------- | -------------------------------------------------------- |
| [00-ARCHITECTURE.md](docs/00-ARCHITECTURE.md)       | Runtime, storage, directory map for developers           |
| [01-OVERVIEW.md](docs/01-OVERVIEW.md)               | Game concept, configuration, time system, company setup  |
| [02-ECONOMIC-MODEL.md](docs/02-ECONOMIC-MODEL.md)   | Revenue, costs, valuation, Bitcoin standard economics    |
| [03-WORKFORCE-TECH.md](docs/03-WORKFORCE-TECH.md)   | Human employees, AI tiers, tech tree milestones          |
| [04-POLITICS-EVENTS.md](docs/04-POLITICS-EVENTS.md) | Political system, black swan events, player interactions |
| [05-VICTORY-UI-ARCH.md](docs/05-VICTORY-UI-ARCH.md) | Scoring, UI specs, technical architecture                |
| [06-SYSTEM-MODEL.md](docs/06-SYSTEM-MODEL.md)       | Simulation stocks/flows, tick order, batch reports       |

---

## Quick Reference

### Core Game Loop

```
Weekly: Set budget allocations → Daily: Simulation ticks → Observe: Updates → Adapt
```

### Key Features

- **2-20 players** (humans + AI bots)
- **Real-time simulation** at 0-10 game-days per second (0.1 step)
- **~10-12 years** of gameplay (current date → singularity; default median near 2037)
- **Bitcoin standard transition** mechanics
- **Tech tree** with AI, robotics, energy, biotech, quantum, space milestones
- **Black swan events** with cascading consequences
- **Humanity score** alongside wealth for victory

### Industries

`ai_ml` | `robotics` | `biotech` | `energy` | `finance` | `semiconductors` | `consumer_tech` | `defense`

### Locations

`san_francisco` | `austin` | `new_york` | `shenzhen` | `london` | `singapore` | `berlin` | `dubai`

### Tradeable Assets

`stock_index` | `bond_index` | `gold` | `bitcoin` | `real_estate` | `player_companies`

### AI Employee Tiers

Availability, human-equivalent weights, base annual cost, and how monthly cost is
derived (`getAIMonthlyCost` / year-over-year decay) all live in one place: [src/lib/game/constants/config/aiTiers.ts](src/lib/game/constants/config/aiTiers.ts).

### Key Tech Milestones

Milestones unlock over the campaign as global and company R&D progress; order and calendar timing vary with investment, policy, events, and pacing.

- **Energy and industry** — e.g. fusion and related breakthroughs that shift the macro economy.
- **AI and robotics** — capable AI labor, human-scale automation, richer multimodal systems.
- **Intelligence trajectory** — staged advances toward proto-AGI, AGI, and ASI as modeled in the tech tree.
- **Endgame** — singularity conditions that can end the match when reached.

Exact milestone definitions live in the codebase under `src/lib/game/techTree/` (catalog and data files).

### Monetary Standards

| Aspect     | Fiat          | Bitcoin                |
| ---------- | ------------- | ---------------------- |
| Inflation  | 2-8%          | -5 to -15% (deflation) |
| Borrowing  | Cheap, common | Expensive, rare        |
| Equity P/E | 20x+          | 3-5x                   |
| Saving     | Penalized     | Rewarded               |

---

## Tech Stack

- **Frontend**: SvelteKit + TypeScript
- **Backend**: Cloudflare Pages (SvelteKit API) + **GameRoom** Durable Object worker (simulation ticks + ACTIVE mutations)
- **Storage**: KV (lobby), shared game-state Durable Object (ACTIVE/COMPLETED via multiplayer-framework worker)
- **Real-time**: Shared WebSocket worker (`gameAction` / `gameSnapshot` push)

---

## Local development

Full gameplay (creating a game, advancing time, WebSocket sync) needs four local processes. One command starts all four.

### One command

Run this from the **repository root** (the directory that contains the top-level `package.json`):

```bash
npm run dev -w into-the-singularity
```

The `-w` flag selects the `into-the-singularity` workspace. npm then runs that package's `dev` script with the working directory set to `packages/into-the-singularity`. The same `-w` command also works when your shell is already inside `packages/into-the-singularity`, because npm walks up to the workspace root. From that package directory, `npm run dev` (no `-w`) starts the same stack.

`dev` is `dev:full`. That starts every service this game needs:

| Service                 | Port | Role                                                                                 |
| ----------------------- | ---- | ------------------------------------------------------------------------------------ |
| Shared WebSocket worker | 8787 | Game persistence and push sync. Creating a game calls this worker.                   |
| SvelteKit (Vite)        | 5175 | UI at http://localhost:5175. Local auth's default app base is this URL.              |
| Pages / KV              | 8788 | `wrangler pages dev` proxies Vite (`--proxy 5175`) and applies the local KV binding. |
| GameRoom worker         | 8791 | 1 Hz simulation tick loop and authoritative ACTIVE mutations.                        |

Ports come from the scripts. Vite is `vite dev --port 5175`. GameRoom is `wrangler dev --config worker/wrangler.toml --port 8791`. The WebSocket worker is root `dev:websocket`: `wrangler dev` in `packages/multiplayer-framework/src/worker` with no `--port`, so it uses Wrangler's default **8787** (the package `dev:preview` script passes `--port 8787` for the same worker). Pages is `wrangler pages dev` with no `--port`, and `wrangler.toml` has no `dev.port`, so it uses Wrangler's default **8788**.

`npm run dev:wrangler -w into-the-singularity` starts Vite, Pages/KV, and GameRoom only. It leaves the WebSocket worker stopped. Creating a game then fails with `Cannot connect to game server: fetch failed` until something is listening on 8787.

Vite on its own (`dev:vite`) serves the lobby shell. Time advances when the GameRoom worker on 8791 is running.

Wait until both health checks succeed before using the UI:

```bash
curl -s http://127.0.0.1:8787/health
# expect HTTP 200 (shared WebSocket / game-state worker)

curl -s http://127.0.0.1:8791/health
# {"ok":true,"service":"into-the-singularity-game-room"}
```

Pages on 8788 has no health URL in these scripts. That process listens on http://localhost:8788.

If create-game fails with `Cannot connect to game server` / `Restart the WebSocket worker`, **8787 is down**. In a second terminal from the repository root:

```bash
npm run dev:websocket
# or, if a stuck wrangler is holding the port:
npm run dev:websocket:restart
```

Then retry create-game (keep your Singularity app terminal running).

If time does not advance, check the terminal for `[gameRoomClient] GameRoom start failed`. That usually means the GameRoom worker is not running, or port 8791 is already taken. GameRoom listens on **8791** (`--port 8791`). **8788** is the Pages default for this script, and the Depths & Dragons session worker (`npm run dev:depths-session` from the repository root) also binds 8788. Run only one listener on 8788.

### Start each service on its own

`-w` commands below are run from the **repository root**. The WebSocket script lives on the root `package.json`; running `npm run dev:websocket` from `packages/into-the-singularity` fails with `Missing script`.

**Shared WebSocket worker (8787)** — repository root:

```bash
npm run dev:websocket
```

That is `cd packages/multiplayer-framework/src/worker && wrangler dev --log-level warn`. If a stuck process is holding 8787, use `npm run dev:websocket:restart` from the same directory.

**Vite UI (5175)** — repository root:

```bash
npm run dev:vite -w into-the-singularity
```

That is `vite dev --port 5175` in `packages/into-the-singularity`.

**Pages / KV (8788)** — there is no npm script for Pages alone. The command inside `dev:wrangler`, from `packages/into-the-singularity` (so Wrangler loads that package's `wrangler.toml`):

```bash
npx wrangler pages dev --local --kv INTO_THE_SINGULARITY_KV --proxy 5175 --inspector-port 0
```

Vite needs to be listening on 5175 first. `--proxy 5175` forwards the UI to it.

**GameRoom worker (8791)** — repository root:

```bash
npm run dev:worker -w into-the-singularity
```

That is `wrangler dev --config worker/wrangler.toml --port 8791 --inspector-port 0` in `packages/into-the-singularity`.

**Vite + Pages/KV + GameRoom, without the WebSocket worker** — repository root:

```bash
npm run dev:wrangler -w into-the-singularity
```

Optional env (see root [`.env.example`](../../.env.example)): `VITE_LOG_LEVEL`, `LOG_LEVEL`, `FETCH_INITIAL_ASSET_PRICES`.

Architecture: [docs/00-ARCHITECTURE.md](docs/00-ARCHITECTURE.md). Authority model: [docs/adr/0010-singularity-game-room-authority.md](../../docs/adr/0010-singularity-game-room-authority.md).

### Tests

```bash
npm run test -w into-the-singularity
npm run test:e2e:smoke -w into-the-singularity   # requires dev:full stack or equivalent
```

### Deployment

Two Cloudflare Workers plus Pages:

1. **GameRoom worker** (`into-the-singularity-game-room`) — simulation + ACTIVE mutations
2. **Pages app** (`into-the-singularity`) — UI and API (proxies ACTIVE POSTs to GameRoom via service binding)
3. **Shared WebSocket worker** — deploy first for realtime sync

```bash
npm run deploy:worker                    # shared WebSocket worker (repo root)
npm run deploy -w into-the-singularity   # GameRoom worker + Pages build/deploy
```

---

## Community (Discord)

**Join the server:** [https://discord.gg/jRBq263xqs](https://discord.gg/jRBq263xqs)

### In-app link

When `VITE_DISCORD_INVITE_URL` is set, the **waiting room** and **create-game** screen show a Community Discord link.

- **Local dev:** add it to `packages/into-the-singularity/.env` (not committed; see root [`.env.example`](../../.env.example)). Restart Vite after changes.
- **Cloudflare Pages:** this repo keeps the public invite in [`wrangler.toml`](./wrangler.toml) under `[vars]` and `[env.production.vars]` so builds pick it up when the project manages plain variables through Wrangler (Dashboard may only allow **Secrets** for those projects).

### Operator checklist: create the server

1. Create a server named **Into the Singularity** (subtitle optional, e.g. multiplayer grand strategy).
2. Turn on **Community** in Server Settings (Rules, Welcome Screen, moderation tools).
3. Set **verification level** to at least **Medium** to reduce spam as the invite spreads.
4. Prefer **default notification** “only @mentions” on busy channels where Discord allows it.

### Operator checklist: channels and roles

Create a small set of long-lived channels (avoid one channel per match):

| Channel                                                 | Purpose                                                             |
| ------------------------------------------------------- | ------------------------------------------------------------------- |
| Rules (or Discord’s rules channel)                      | Short rules: respect, no NSFW, no piracy, how to report bugs.       |
| `#announcements`                                        | Post-only for admins: patch notes, playtests, invite changes.       |
| `#general`                                              | Casual chat.                                                        |
| `#looking-for-game`                                     | Scheduling and **paste the live game URL**; pin a template (below). |
| `#bugs-feedback`                                        | Repro steps and screenshots.                                        |
| Voice: `voice-table-1` (and optionally `voice-table-2`) | Static voice rooms for sessions.                                    |

Roles: keep **Admin** / **Moderator** small; optional **@Notify** (opt-in) for scheduled lobby pings instead of frequent `@everyone`.

**Pinned LFG template** (for `#looking-for-game`):

```text
Time: … (include UTC or IANA timezone) | Need: N players | Pace: casual/competitive
Game link: <paste URL>
Voice: optional — Discord voice-table-1
```

Encourage **threads** under a pinned “How to join a game” post so one night’s planning does not bury the channel.

### Operator checklist: invites

- Use a **non-expiring** invite for the site, README, `wrangler.toml`, and local `.env` (rotate if it leaks; update all copies).
- For risky public posts (e.g. large subreddits), use a **short-lived** or **member-capped** invite instead.
- Enable **raid** protections and **slow mode** on `#general` if spam appears.

### Operator checklist: outreach

Discord is a **hub after first touch**, not primary discovery. In parallel:

- Reuse one **short pitch** (paragraph + screenshot + game URL + Discord) everywhere you post.
- Post only where allowed and on-topic (strategy / sim / relevant niches); follow each community’s self-promo rules.
- Ask playtesters to **bring one friend** when possible.

---

## Batch simulation reports

Headless singularity timeline benchmarks (`singularity-batch-report`) run many seeded simulations and write timestamped **HTML + JSON** under `reports/` (gitignored). Use them to compare policy scenarios, days-to-singularity, and BTC transition timing.

From the repo root:

```bash
npm run simulate:singularity-report -w into-the-singularity -- --help
```

Example (128 seeds × nine policy scenarios):

```bash
npm run simulate:singularity-report -w into-the-singularity -- --seeds 1-128 --paths none,pro-crypto,anti-crypto,fast-tech,slow-tech,fast-tech-anti-crypto,fast-tech-pro-crypto,slow-tech-pro-crypto,slow-tech-anti-crypto
```

`--paths` values match **Game Settings → Policy Scenario** (`none` = no preset). Total runs = seeds × paths.

Full options, harness behavior, and report fields: [docs/06-SYSTEM-MODEL.md §5.3](docs/06-SYSTEM-MODEL.md#53-batch-reports-singularity-timeline-harness).

---

## Key Design Decisions

1. **Time Control**: Human players vote on speed (0-10); mean determines actual rate
2. **Budget Cycle**: Weekly allocations, daily simulation ticks
3. **Visibility**: Core stats public, cash/debt/allocations hidden
4. **Negotiations**: Binding proposal system with accept/decline/counter
5. **Scoring**: Weighted combination of wealth (logarithmic) and humanity score
6. **Black Swans**: Per-event annual probability × global multiplier (0-1)
7. **Starting Prices**: When creating a game, the server can fetch initial BTC and gold from external APIs (CoinGecko, with Coinbase spot as BTC fallback; Free Gold API) for the start date. Either asset may succeed independently; set `FETCH_INITIAL_ASSET_PRICES=false` to disable and use built-in defaults (see root `.env.example`).
8. **Elimination**: Bankruptcy eliminates player; can spectate afterward
