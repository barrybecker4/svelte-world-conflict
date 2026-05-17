# Dungeons & Dragons (AI Dungeon Master)

Async multiplayer text adventures with an AI Dungeon Master, built on the monorepo `multiplayer-framework`.

## Development

```bash
# From repo root — WebSocket state worker (shared game blobs)
npm run dev:websocket

# Session worker (LLM + per-game WebSocket) — separate terminal
npm run deploy:worker -w dungeons-and-dragons   # or: cd packages/dungeons-and-dragons && npm run deploy:worker

# Pages app with local KV
npm run dev:wrangler -w dungeons-and-dragons
```

Default ports: framework worker `8787`, session worker `8788` (configure in `worker/wrangler.toml`), Vite `5177`.

## Configuration

| Env / binding | Purpose |
|---------------|---------|
| `DND_KV` | Lobby, paused games, stats |
| `RULES_INDEX` | Vectorize index for SRD RAG |
| `LLM_PROVIDER` | `workers-ai` (default), `claude`, `openai`, `gemini` |
| `WORKERS_AI_NARRATIVE_MODEL` | Default `@cf/meta/llama-3.3-70b-instruct-fp8-fast` ([catalog](https://developers.cloudflare.com/workers-ai/models/)) |
| `WORKERS_AI_STRUCTURED_MODEL` | Default `@cf/meta/llama-3.1-8b-instruct-fast` (bookkeeping JSON) |
| `SHARED_STATE_WORKER_URL` | Framework worker for `/state` |
| `ANTHROPIC_API_KEY` etc. | When using non-Workers-AI providers |

Workers AI uses the `[ai]` binding in `worker/wrangler.toml` (remote inference in local dev). No separate API key is required on your Cloudflare account beyond normal Workers AI billing/limits.

## SRD ingest

The AI Dungeon Master grounds rulings in the **D&D 5e System Reference Document (SRD)** — the CC-BY 4.0 rules text published by Wizards of the Coast (not proprietary AD&D books). On each turn the session worker builds a short query from recent events and player messages, retrieves the most relevant SRD passages, and injects them into the DM system prompt under `RELEVANT RULES` (see `worker/rag/query.ts` and `worker/prompts.ts`).

**What `npm run ingest:srd` does**

1. Reads SRD markdown from `src/lib/data/srd/raw/` (e.g. `sample.md`, or a full export you add).
2. Splits it into paragraph-sized chunks and writes `src/lib/data/srd/chunks.json` (committed; enough for local dev).
3. Emits `scripts/srd-vectorize.ndjson` for upload to Cloudflare **Vectorize** (`RULES_INDEX`).

At runtime, `queryRules` embeds the turn context with Workers AI, queries Vectorize when the binding is present, and falls back to keyword search over `chunks.json` otherwise — so local play works without a Vectorize index, but production needs one for semantic retrieval over the full corpus.

**Local dev (default)**

```bash
npm run ingest:srd -w dungeons-and-dragons
```

Uses the checked-in `chunks.json` / `raw/sample.md` unless you replace them.

**Production Vectorize**

```bash
# After ingest:srd
npx wrangler vectorize create dnd-rules-index --dimensions=1024 --metric=cosine
CLOUDFLARE_API_TOKEN=... npm run embed:srd -w dungeons-and-dragons
npx wrangler vectorize insert dnd-rules-index --file=packages/dungeons-and-dragons/scripts/srd-vectorize.ndjson
```

`ingest:srd` writes NDJSON with empty `values`; run `embed:srd` to fill 1024-dim vectors via Workers AI (`@cf/baai/bge-m3`) before `vectorize insert`. Wire the index as `RULES_INDEX` in `worker/wrangler.toml`. See `src/lib/data/srd/raw/README.md` for where to place a full SRD export.

See [PLAN.md](./PLAN.md) for roadmap and checklists.

## License

AGPL-3.0-only. SRD content is CC-BY 4.0 — see [static/ATTRIBUTION.md](./static/ATTRIBUTION.md).
