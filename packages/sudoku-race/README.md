# Sudoku Race

Multiplayer sudoku — race to finish first (competitive) or solve together (collaborative).

## Development

Requires the multiplayer WebSocket worker on port 8787:

```bash
npm run dev:full -w sudoku-race   # WebSocket worker + Vite + local KV (recommended)
# or separately:
npm run dev:websocket             # from repo root
npm run dev:wrangler -w sudoku-race
```

With KV bindings locally:

```bash
npm run dev:wrangler -w sudoku-race
```

## Tests

```bash
npm test -w sudoku-race
npm run test:e2e:smoke -w sudoku-race
```

## Architecture

Same shell as Word Shake (`boggle`): SvelteKit Pages API + KV (pending lobby) + game-state DO (active) + WebSocket notify + REST refetch.

Game logic lives in `src/lib/game/` (solver, generator, validation, actions, redaction).

## Deployment

See [DEPLOYMENT.md](../../DEPLOYMENT.md) (Sudoku Race section). Summary:

1. Create production (and preview) KV namespaces for `SUDOKU_RACE_KV` and put the production id in `wrangler.toml` under `[env.production]`.
2. Ensure the shared WebSocket worker is deployed (`npm run deploy:worker` from repo root).
3. Connect a Cloudflare Pages project to Git (project name `sudoku-race`, root `packages/sudoku-race`, build `npm install && npm run build`, output `dist`).
4. Bind `SUDOKU_RACE_KV` in Pages → Settings → Functions → KV Namespace Bindings.

Manual deploy (optional): `npm run deploy -w sudoku-race`
