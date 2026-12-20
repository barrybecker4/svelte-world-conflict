# Splash

Multiplayer fluid-stealing arena. Paint dams to redirect rival streams into your drain hole. Up to 4 human/AI players; most steal volume when time expires wins.

## Development

```bash
# From repo root (requires shared WebSocket worker on 8787)
npm run dev:full -w splash

# Or splash stack only (Vite 5189 + Pages KV + room worker 8796)
npm run dev -w splash
```

## Architecture

- **Lobby**: shared multiplayer worker (8787)
- **In-match**: `SplashRoom` Durable Object at 10 Hz (8796), or browser-local for ≤1 human
- **Client**: full-arena paint canvas; Build/Destroy on the HUD (mirrored in the side panel) + power in the side panel

See [CONTEXT.md](CONTEXT.md) for domain terms.
