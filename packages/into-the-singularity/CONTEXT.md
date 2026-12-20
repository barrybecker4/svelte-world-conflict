# Into the Singularity

Grand-strategy economic simulation: each **Player** runs a **Company** through weekly **Budget** choices while a **Macro economy** advances by **Tick**; tech, policy, and **Black swan** events reshape the world. Uses the shared multiplayer platform for sync and persistence.

Platform terms: [multiplayer-framework/CONTEXT.md](../multiplayer-framework/CONTEXT.md). Map: [CONTEXT-MAP.md](../../CONTEXT-MAP.md). Design detail: [docs/](docs/).

Lobby join mode is **slots** (**Choose seat**, then company setup). Friends join with the 4-character **Room code**.

## Core loop

**Company**:
The **Player**’s firm (industry, location, tier, financials) competing for market share and valuation.
_Avoid_: corp, firm (inconsistent UI)

**Budget** (weekly):
Allocation of spend across R&D, marketing, lobbying, hiring, investments, and debt actions for the upcoming game-week.
_Avoid_: spend plan, capex sheet

**Game week**:
The planning period after which **Budget** choices apply and simulation processes run.
_Avoid_: turn (board-game sense), round

**Tick**:
A simulation time step (game-days advance at a voted rate); drives revenue, costs, events, and indicators.
_Avoid_: frame, pulse

**Macro economy**:
Global indicators (GDP, unemployment, inflation, adoption curves, etc.) shared by all **Companies**.
_Avoid_: world state (platform sense), globals

## Policy and shocks

**Policy question**:
A milestone-linked decision that shifts macro or humanity metrics when resolved.
_Avoid_: election, referendum (unless UI uses those words)

**Abstain**:
A silent recorded policy vote written on wall-clock expiry for humans who never voted; it does not shift lobby odds (same as not voting).
_Avoid_: skip, timeout (UI may say “time resumes”; ledger still stores abstain)

**Humanity score**:
Aggregate social/outcome metric influenced by tech and **Policy** choices.
_Avoid_: morale, happiness index

**Black swan**:
A rare scripted shock event with duration and effects on macro or **Companies**.
_Avoid_: random event (generic), disaster card

## Technology and workforce

**Tech tree**:
Directed milestones unlocking capabilities and triggering **Policy questions**.
_Avoid_: research graph, skill tree

**Milestone**:
A achieved node on the **Tech tree** that can gate events, metrics, or industries.
_Avoid_: upgrade, unlock (generic)

**AI workforce**:
Share of work performed by AI tiers versus humans inside a **Company**’s operations model.
_Avoid_: automation slider (UI control name)

## Monetary systems

**Monetary standard**:
Whether the world runs on fiat, transitional, or **Bitcoin standard** economic rules.
_Avoid_: currency mode, money type

**Bitcoin standard**:
Deflationary hard-money regime where nominal BTC GDP and valuation rules differ from fiat play.
_Avoid_: crypto mode, hard money (vague)

**Market share**:
A **Company**’s fraction of industry revenue among active competitors, updated weekly.
_Avoid_: slice, dominance percent

**Valuation**:
Implied company worth from earnings, growth, tech, and **Monetary standard** rules.
_Avoid_: market cap (unless UI says cap)

## Simulation kernel (ADR 0009 Phase 5)

**Simulation kernel**:
Pure calendar advance in `lib/game/simulation/advanceSimulation` (and day/weekly/macro modules). GameRoom invokes it via `reduceSingularity` — sole ACTIVE tick writer (ADR 0010). Client does **not** full-reduce yet; see **SingularitySyncClient**.
_Avoid_: GameLoop (removed), advanceSimulationTick (removed wrapper name)

## Action-sync protocol (ADR 0009)

**Action** (wire):
One authoritative game-state mutation, typed as `SingularityAction`, sent to clients as a `gameAction` WebSocket message after the server applies it.
_Avoid_: command (ambiguous), event (reserved for `GameEvent` log entries)

**seq** / **actionSeq**:
Monotonic integer incremented by `reduceSingularity` for every applied **Action**; persisted in `GameState.actionSeq`; carried in `gameAction` envelopes for gap detection.
_Avoid_: version, revision

**Presentation**:
Wire-only delta attached to a `SingularityWireAction` — carries `newEventLogEntries`, `newMacroHistoryEntries`, tick cursors, and trade/proposal results so clients can update UI without waiting for a full snapshot.
_Avoid_: payload extras, metadata

**Snapshot** (`gameSnapshot`):
Full-state checkpoint broadcast on join, reconnect, game end, or after a sequence gap; used by `SingularitySyncClient.applySnapshot` to re-anchor local state.
_Avoid_: full state push (old term), gameUpdate (legacy WS message)

**SingularitySyncClient**:
Client-side class that applies `gameAction` messages (with `SingularityWireAction` + **Presentation**) and `gameSnapshot` messages to maintain local `GameStateData`, detect gaps, and fire state-change callbacks. For `advanceSimulation`, applies presentation deltas only until Phase 5b wires remaining `Math.random` through `simulationRng` for deterministic client replay.
_Avoid_: sync store, WS state manager; pretending the client full-reduces the **Simulation kernel** today
