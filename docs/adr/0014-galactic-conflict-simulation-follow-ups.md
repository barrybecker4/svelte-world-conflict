# Galactic Conflict simulation follow-ups

## Status

Proposed

## Context

Galactic Conflict already follows Pages-authoritative action-sync ([ADR 0007](0007-galactic-conflict-action-sync.md)): clients POST player commands; the server reduces and broadcasts `gameAction`; clients replay the same reducer. There is no optimistic game-state mutation.

Two player-facing confusion cases motivated this note:

1. **Build Ships dialog** briefly showing nonsense projections (e.g. negative resources) after confirm — caused by UI preview math on live props while the modal stayed open through refetch, not by authoritative state going negative.
2. **Battle outcome** showing survivors in the overlay (e.g. 3) while the planet glyph showed a higher live count (e.g. 8) — caused by outcome UI reading live `planet.ships` after the same `advanceSimulation` tick had already applied AI builds (or later reinforcements), while the overlay still showed that battle’s replay survivors.

`advanceSimulation` currently bundles armada arrivals, battles, resource ticks, and AI into one action. Battle replays ride as wire-only `presentation` and are not persisted in KV, so post-hoc reconstruction of “why did the planet show 8?” is hard.

Armada travel animation does **not** require sim ticks: fleets carry `departureTime` / `arrivalTime` and the client interpolates. Keep-alive only needs to resolve arrivals when due.

## Decision

Keep v1 as in ADR 0007 for now. Pursue these follow-ups when prioritized:

1. **Action / presentation audit log** — Persist (or export) seq-ordered actions plus battle presentation so a match can be reconstructed as initial state → each action → resulting state. Minimum useful slice: `advanceSimulation` presentation for battles.

2. **Finer simulation actions** — Split coarse ticks toward player-meaningful events closer to: ships built, armada sent, battle/reinforce/conquer resolved (plus separate `resourceTick` / `aiActed` if needed). Do not remove timed simulation; replace keep-alive-driven bundling gradually.

3. **Server-driven scheduling** — Drive arrivals/ticks with a Worker/DO alarm or cron so closed tabs do not stall the match.

4. **Outcome UI** (done in product code) — While a battle animation is in `outcome` / `done`, the planet glyph shows that replay’s `winnerShipsRemaining` / winner, not live planet state. After the animation is removed, live state applies (including same-tick AI builds).

Same-tick AI builds after conquest remain allowed; they are authoritative. Deferring AI to the next tick is optional and not required for correct UX once outcome display uses the replay snapshot.

## Consequences

- Clarifies that “Redux-like” sync is already in place; remaining issues are presentation coupling and auditability
- Avoids a premature rewrite that drops `advanceSimulation` without a replacement for resources and AI
- Gives a backlog for history tooling and finer-grained notifications without blocking the battle glyph fix

## References

- [ADR 0007 — Galactic Conflict action-sync](0007-galactic-conflict-action-sync.md)
- [packages/galactic-conflict/CONTEXT.md](../packages/galactic-conflict/CONTEXT.md)
