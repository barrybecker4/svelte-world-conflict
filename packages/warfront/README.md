# Warfront

Supreme Commander–inspired land RTS for 1–6 players (humans or AI). Build bases, stream mass and energy, lasso armies across a zoomable battlefield, and destroy enemy HQs. Original procedural art via PixiJS — no third-party game assets.

## Development

```bash
# From repo root (requires shared WebSocket worker on 8787)
npm run dev:full -w warfront

# Or warfront stack only (Vite 5186 + Pages KV + room worker 8793)
npm run dev -w warfront
```

## Architecture

- **Lobby**: shared multiplayer worker (8787)
- **In-match**: `WarfrontRoom` Durable Object at 10 Hz (8793)
- **Client**: PixiJS camera (pan/zoom/LOD), lasso selection, attack-move, control groups, minimap

See [CONTEXT.md](CONTEXT.md) for domain terms.
