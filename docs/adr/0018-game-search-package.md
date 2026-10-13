---
status: accepted
---

# Shared hook-based alpha–beta in `game-search`

Turn-based games that need classic minimax share a small pure-TS package [`packages/game-search`](../../packages/game-search): `minimaxAlphaBeta` plus `MinimaxHooks<S>` (`shouldAbort`, `cutoffScore`, `expand`). Games supply move generation, evaluation, and ordering; the package owns only the search loop.

**Consumers:** Quantum Tic-Tac-Toe, Capablanca Shogi, Barricade, and World Conflict.

## Considered options

- **Put search in `multiplayer-framework`** — rejected. The framework is WebSocket / lobby / sync infrastructure; tree search is an orthogonal concern (same reason UI lives in `shared-ui`, not the worker).
- **Leave per-game copies** — rejected once multiple games shared the same immutable-state hook shape.
- **Full chess-engine framework (TT, make/unmake, ID helpers as required API)** — deferred. Only the ~50-line alpha–beta core is shared.

## Barricade

Barricade previously used mutable `SearchContext`, make/unmake, and a transposition table. To reuse the shared immutable hooks API, search now clones via `applyFullMove` / `applyPawnMove` and ranks candidates with plain `evaluate`. Make/unmake, Zobrist TT, and the scratch layer were removed. Golden search fixtures remain the acceptance suite; they still match without TT at current depths.

## World Conflict

World Conflict’s incremental `Node` + `minMaxDoSomeWork` walker was plain minimax **without** alpha–beta, with depth capped at 1–2 (`AI_MAX_DEPTH_BY_LEVEL`) and think budgets of a few tens of milliseconds. That stepper bought interruptibility but not search quality. Search now uses `game-search` hooks with cloned `GameState` from `CommandProcessor`; evil collaboration eval, capped move gen, and Nice/non-Nice `EndTurnCommand` tie-breaks stay in the game package (tie-break at the root).

## Consequences

- New games that use immutable state + hook expand/eval should depend on `game-search`, not reimplement alpha–beta.
- If a future game needs mutable TT/make-unmake for performance, extend `game-search` with an in-place API rather than forking the AB loop per package.
