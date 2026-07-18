# Space War

Multiplayer gravity combat inspired by 1980s Spacewar. Up to 6 human/AI players fight in a 6000×5000 toroidal world with planet gravity, phasers, photon torpedoes, cloaking, and hyperspace.

## Development

```bash
# From repo root (requires shared WebSocket worker on 8787)
npm run dev:full -w space-war

# Or space-war stack only (Vite 5182 + Pages KV + room worker 8792)
npm run dev -w space-war
```

## Architecture

- **Lobby**: shared multiplayer worker (8787)
- **In-match**: `SpaceWarRoom` Durable Object at 20 Hz (8792)
- **Client**: per-player camera viewport, QWERTY controls (Q/W/E/A/S/D/Z/X/C)

See [CONTEXT.md](CONTEXT.md) for domain terms.
