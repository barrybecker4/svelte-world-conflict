# Matchwise

Multiplayer pattern-matching card game (1–12 players). Find triples where every trait is all alike or all different.

## Development

```bash
npm run dev:websocket          # from repo root (port 8787)
npm run dev:wrangler -w matchwise
```

Port **5184**.

## Tests

```bash
npm test -w matchwise
npm run test:e2e:smoke -w matchwise
```

## Deploy

Production KV namespace `MATCHWISE_KV` is configured in [`wrangler.toml`](wrangler.toml). Connect a Git-backed Cloudflare Pages project — see [DEPLOYMENT.md](../../DEPLOYMENT.md#step-1f-create-matchwise-pages-project).

```bash
npm run deploy -w matchwise   # manual one-off deploy (Git integration preferred)
```
