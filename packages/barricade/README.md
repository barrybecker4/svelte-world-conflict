# Barricade

Two-player race on a 14×11 board. Each player has two pawns. Move a pawn, then place a wall. One pawn on an opponent home wins. Built with SvelteKit and the [multiplayer-framework](../multiplayer-framework): KV storage, WebSocket notify, lobby, and waiting room — same two-seat shell as [quantum tic-tac-toe](../quantum-tic-tac-toe).

Inspired by Philip Slater’s **Blockade** (1975), published in the US by Lakeside and elsewhere as **Cul-de-sac**. Barricade is an unofficial fan variant with its own rules and presentation — not affiliated with Lakeside or any Blockade publisher. See [static/ATTRIBUTION.md](static/ATTRIBUTION.md).

See [CONTEXT.md](CONTEXT.md) for domain terms.

## Lobby

Exactly two seats. You take one. The other seat is either open for a human or a computer opponent at easy, medium, or hard. Drag the seat cards to choose who moves first (amber). Choose a turn timer (30 seconds to 3 minutes, default 1 minute); if a player does not finish their turn in time, they lose. The computer searches on its first turn as well as later ones.

## Rules

- The board is 14 rows by 11 columns. Each player starts with two pawns on their homes.
- On your turn, move one pawn, then place one wall. A pawn may step one or two squares orthogonally, or one square diagonally when a path around the corner is open.
- Landing on an opponent home wins immediately. That turn does not place a wall. One pawn on an opponent home is enough.
- A wall covers two adjacent edges, upright or sideways. Either player may place either orientation. Walls are unlimited.
- You cannot place a wall that overlaps an existing wall, crosses one, or cuts either player off from the opponent homes. If no legal wall remains, the pawn move stands and the turn passes.

## Develop

```bash
# from repo root — install once
npm install

# worker (required for realtime lobby / updates)
npm run dev:websocket

# game (port 5192)
npm run dev -w barricade
```

Open http://localhost:5192.

Optional KV locally:

```bash
npm run dev:wrangler -w barricade
```

## Build / deploy

```bash
npm run build -w barricade
cd packages/barricade && wrangler pages deploy dist
```

Create a KV namespace for `BARRICADE_KV` in Cloudflare and set its id in `wrangler.toml`. The shared WebSocket worker must be deployed for lobby notifications (`npm run deploy:worker`).

## Test

```bash
npm run test -w barricade
```
