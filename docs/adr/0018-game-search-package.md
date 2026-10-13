---
status: accepted
---

# Shared hook-based alpha–beta in `game-search`

Turn-based games that need classic minimax share a small pure-TS package [`packages/game-search`](../../packages/game-search): `minimaxAlphaBeta` plus `MinimaxHooks<S>` (`shouldAbort`, `cutoffScore`, `expand`). Games supply move generation, evaluation, and ordering; the package owns only the search loop. Quantum Tic-Tac-Toe and Capablanca Shogi consume it today.

## Considered options

- **Put search in `multiplayer-framework`** — rejected. The framework is WebSocket / lobby / sync infrastructure; tree search is an orthogonal concern (same reason UI lives in `shared-ui`, not the worker).
- **Leave per-game copies** — rejected once two games already shared the same immutable-state hook shape; a third copy would diverge.
- **Full chess-engine framework (TT, make/unmake, ID helpers as required API)** — deferred. Only the ~50-line alpha–beta core is shared now.

## Future consumers

### Barricade

[`packages/barricade/src/lib/game/ai/search.ts`](../../packages/barricade/src/lib/game/ai/search.ts) uses mutable `SearchContext`, make/unmake, and a transposition table. An immutable `children: S[]` hooks API would fight that model. Realistic path: extend `game-search` with **mutable / in-place** hooks (apply/unapply by move index) and optional TT probe/store, then migrate using barricade’s golden search tests as the acceptance suite. Cloning every child state would likely regress performance.

### World Conflict

[`packages/world-conflict/src/lib/server/ai/MiniMaxSearch.ts`](../../packages/world-conflict/src/lib/server/ai/MiniMaxSearch.ts) is not recursive alpha–beta: it walks an incremental `Node` tree with time-sliced `minMaxDoSomeWork`, command-shaped moves, and evil-vs-human eval bias. Paths to `game-search`: **(A)** share only a time-budget / iterative-deepening coordinator, or **(B)** rewrite onto hook alpha–beta with simulated `GameState` clones (heavy; must preserve `EndTurnCommand` tie-breaks). Heuristics stay in the game package either way.

## Consequences

- New games that use immutable state + hook expand/eval should depend on `game-search`, not reimplement alpha–beta.
- Barricade and world-conflict stay local until their search shapes are deliberately redesigned toward a shared API.
