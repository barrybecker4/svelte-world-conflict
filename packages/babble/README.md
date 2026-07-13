# Babble

Scrabble-inspired multiplayer word placement on a shared 15×15 board.

## Dev

```bash
npm run dev:websocket
npm run dev -w babble
# or with local KV:
npm run dev:wrangler -w babble
```

Port: **5185**.

## Options

- **Play mode**: turns or async (all at once; first valid submit wins cell conflicts)
- **Hints**: optional top-5 legal placements (host setting)
- **Turn timer**: 1–10 minutes or unlimited (turn mode)
- **Players**: 1–6 (solo forces async)

## Dictionary

Shared `word-dictionary` package (English OpenList, lengths 2–15).
