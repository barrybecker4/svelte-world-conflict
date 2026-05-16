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

```bash
npm run ingest:srd -w dungeons-and-dragons
```

See [PLAN.md](./PLAN.md) for roadmap and checklists.

## License

AGPL-3.0-only. SRD content is CC-BY 4.0 — see [static/ATTRIBUTION.md](./static/ATTRIBUTION.md).
