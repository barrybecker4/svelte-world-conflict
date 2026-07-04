# Sudoku Race

Multiplayer sudoku — race to finish first (competitive) or solve together (collaborative).

## Development

Requires the multiplayer WebSocket worker on port 8787:

```bash
npm run dev:websocket          # from repo root
npm run dev -w sudoku-race     # port 5183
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
