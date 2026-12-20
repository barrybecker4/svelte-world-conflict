# Quantum Tic-Tac-Toe

Two-player quantum tic-tac-toe (Goff ruleset) on a 3×3 grid: **Spooky marks** link cells until **Collapse** resolves a **Cycle**. Same multiplayer shell as [Tic-Tac-Toe](../tic-tac-toe/CONTEXT.md) for **Board**, **Cell**, **Turn**, **Winner**, and **Draw** where those behave identically.

Platform terms: [multiplayer-framework/CONTEXT.md](../multiplayer-framework/CONTEXT.md). Map: [CONTEXT-MAP.md](../../CONTEXT-MAP.md). Lobby join mode is **slots** (**Choose seat**). Friends join with the 4-character **Room code**.

## Quantum play

**Spooky mark**:
A superposed mark tied to a **Move id** and shared across linked **Cells** until **Collapse**.
_Avoid_: quantum piece, ghost mark

**Classical mark**:
A definite X or O locked on one **Cell** after **Collapse** (or initial play).
_Avoid_: normal mark, collapsed piece

**Move id**:
Monotonic id assigned to each placement; links **Spooky marks** that belong to one quantum move.
_Avoid_: move number, turn id

**Cycle**:
A closed loop of spooky links that forces **Collapse choice** when completed.
_Avoid_: loop, circuit

**Entanglement**:
The link between two **Cells** sharing the same spooky **Move id** (player-facing “linked squares”).
_Avoid_: bond, pair (generic)

**Collapse**:
Forcing linked **Spooky marks** to become **Classical marks** on one branch of the **Cycle**.
_Avoid_: measure, resolve (physics jargon in UI)

**Collapse choice**:
Phase where the **Player** who closed the **Cycle** picks which branch of outcomes to realize.
_Avoid_: branch pick, resolution phase

**Collapse option**:
One previewed board outcome the chooser may select during **Collapse choice**.
_Avoid_: timeline, branch

**Playing**:
Phase of normal spooky/classical placement before a **Collapse choice** is required.
_Avoid_: main phase, open play

**Rematch**:
A sibling game created from a completed game that copies both seats (names, AI difficulty), `hostSlotIndex`, and opens a fresh board. Idempotent via `rematchGameId` on the source. Human+AI rematches auto-start. Two-human rematches stay PENDING until every named human **arrives** (`rematchArrivedSlots`) or the host starts early via `/start`. Uses shared `createRematchRouteKit` (see multiplayer-framework **Rematch**).
