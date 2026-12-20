# Galactic Conflict

Real-time multiplayer space conquest: all **Players** act concurrently (no turn order); **Planets** generate resources and are taken by **Armadas** of **Spaceships**. Uses the shared multiplayer platform for sync and persistence.

Platform terms: [multiplayer-framework/CONTEXT.md](../multiplayer-framework/CONTEXT.md). Map: [CONTEXT-MAP.md](../../CONTEXT-MAP.md). Lobby join mode is **slots** (**Choose seat**). Friends join with the 4-character **Room code**.

## Session setup

**Open games list**:
Browse view of joinable setup games before play starts.
_Avoid_: lobby (when you mean the waiting screen for one game)

**Waiting room**:
Pre-start screen for one game: slots, settings, and launch.
_Avoid_: lobby (when you mean this screen)

**Player slot**:
A seat in setup (`Off`, `Set`, `Open`, or `AI`) before the match is live.
_Avoid_: player index

## Space and forces

**Planet**:
A territory on the galaxy map with an owner, volume, and ship count; generates resources over time.
_Avoid_: region (World Conflict term), tile

**Armada**:
A fleet in transit from one **Planet** toward another; arrives on a schedule and may trigger **Battle**.
_Avoid_: fleet (when **Armada** is the UI term), convoy

**Spaceship**:
A unit of military strength built on and stationed at **Planets**; carried by **Armadas** and lost in **Battle**.
_Avoid_: ship (generic), fighter

**Build ships**:
The action to add **Spaceships** at an owned **Planet**, spending that planet’s stored resources.
_Avoid_: recruit, train

## Real-time play

**Resource tick**:
Periodic server-side event that adds resources to owned **Planets** based on volume and rules.
_Avoid_: income turn, harvest phase

**Send armada**:
Dispatch ships from a **Planet** toward another **Planet** (friendly reinforcement or hostile **Conquest** attempt).
_Avoid_: move armies, attack order

**Battle**:
Dice-resolved combat when an **Armada** arrives at a hostile **Planet**.
_Avoid_: skirmish (in UI copy)

**Conquest**:
Successful **Battle** that changes **Planet** ownership to the attacker.
_Avoid_: capture, occupy

**Reinforcement**:
Friendly **Armada** arrival that adds **Spaceships** to a **Planet** you already own.
_Avoid_: resupply (when you mean the game event)

**Dice combat**:
Risk-style random losses applied during **Battle** resolution.
_Avoid_: combat roll (in player-facing text)

**Rematch**:
Sibling game from a COMPLETED match that copies seats and create-time settings (`neutralPlanetCount`, `armadaSpeed`, `gameDuration`, `productionRate`, etc.). Initiator stays seated; other humans become Open so the lobby lists the game. Idempotent via `rematchGameId` on the source. Solo / single-human rematches auto-start; multi-human rematches stay PENDING until each human **arrives** (`rematchArrivedSlots`) or the host starts. Uses shared `createRematchRouteKit` (see multiplayer-framework **Rematch**).

## Action-sync (real-time play)

**Action**:
An authoritative, serializable step applied by `reduceGalacticConflict` on server and clients (`sendArmada`, `buildShips`, `resign`, `advanceSimulation`).
_Avoid_: move (World Conflict term), gameUpdate

**seq** (`actionSeq`):
Monotonic counter on game state; each applied action increments it. WebSocket `gameAction` carries the post-apply seq; `gameSnapshot` checkpoints at seq for join/reconnect.
_Avoid_: version, turn number

**Presentation** (wire-only):
Battle replays and transient UI events attached to `advanceSimulation` actions for client animation; not stored in KV.
_Avoid_: persisting replays in game state
