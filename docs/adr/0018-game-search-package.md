---
status: accepted
---

# Shared hook-based alpha–beta in `game-search`

Turn-based games that need classic minimax share a small pure-TS package [`packages/game-search`](../../packages/game-search): `minimaxAlphaBeta` plus `MinimaxHooks<S>` (`shouldAbort`, `cutoffScore`, `expand`), and `iterativeDeepeningAlphaBeta` for timed root search. Games supply move generation, evaluation, and ordering; the package owns the search loops.

**Consumers:** Quantum Tic-Tac-Toe, Capablanca Shogi, Barricade, and World Conflict.

## Iterative deepening

`iterativeDeepeningAlphaBeta` runs depth `minDepth..maxDepth` (default min 1) with a deadline. **Depth convention:** at iteration `N`, each root move is applied then searched with `minimaxAlphaBeta(child, N - 1, …)`.

**Commit policy:** commit only when a full root pass finishes; if a pass aborts mid-iteration and `depth > 1`, keep the previous committed result; if `depth === 1` aborts partially, still commit the partial iteration best. Optional hooks: `isBetterRootMove`, `shouldStopDeepening`, `pickTie`, custom `now` clock.

**ID consumers:** Capablanca Shogi (hard AI), Quantum Tic-Tac-Toe (`very_hard`), World Conflict (`miniMaxSearch` with `AI_MAX_DEPTH_BY_LEVEL` as max ply). Barricade stays on fixed-depth `chooseBestMove` so golden fixtures remain stable.

## Considered options

- **Put search in `multiplayer-framework`** — rejected. The framework is WebSocket / lobby / sync infrastructure; tree search is an orthogonal concern (same reason UI lives in `shared-ui`, not the worker).
- **Leave per-game copies** — rejected once multiple games shared the same immutable-state hook shape.
- **Full chess-engine framework (TT, make/unmake as required API)** — deferred. Shared surface is alpha–beta plus iterative deepening; TT / make–unmake remain optional future extensions.

## Barricade

Barricade previously used mutable `SearchContext`, make/unmake, and a transposition table. To reuse the shared immutable hooks API, search now clones via `applyFullMove` / `applyPawnMove` and ranks candidates with plain `evaluate`. Make/unmake, Zobrist TT, and the scratch layer were removed. Golden search fixtures remain the acceptance suite; they still match without TT at current depths. Fixed-depth search is intentional so goldens stay pinable; a timed ID path can be added later without replacing `chooseBestMove`.

## World Conflict

World Conflict’s incremental `Node` + `minMaxDoSomeWork` walker was plain minimax **without** alpha–beta, with depth capped at 1–2 (`AI_MAX_DEPTH_BY_LEVEL`) and think budgets of a few tens of milliseconds. That stepper bought interruptibility but not search quality. Search now uses `game-search` iterative deepening with the same depth caps as `maxDepth`; evil collaboration eval, capped move gen, and Nice/non-Nice `EndTurnCommand` tie-breaks stay in the game package (tie-break via `isBetterRootMove`).

## Consequences

- New games that use immutable state + hook expand/eval should depend on `game-search`, not reimplement alpha–beta or per-game iterative deepening.
- If a future game needs mutable TT/make-unmake for performance, extend `game-search` with an in-place API rather than forking the AB loop per package.
