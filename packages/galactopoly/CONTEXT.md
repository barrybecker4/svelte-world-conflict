# Galactopoly

Space-themed Monopoly-like board game: buy **Properties**, build **Colonies** and **Cities**, draw cards, and bankrupt opponents. Uses the shared multiplayer platform for sync and persistence.

Platform terms: [multiplayer-framework/CONTEXT.md](../multiplayer-framework/CONTEXT.md). Map: [CONTEXT-MAP.md](../../CONTEXT-MAP.md).

Lobby join mode is **slots** (**Choose seat**). Friends join with the 4-character **Room code**.

## Board and property

**Board space**:
One position on the track (planet, **Spaceport**, utility, tax, or special square).
_Avoid_: tile, cell

**Property**:
A purchasable planet (or color group member) that earns **Rent** when opponents land there.
_Avoid_: deed, planet (when you mean ownership mechanics)

**Solar system**:
A color group of related **Properties** whose **Rent** scales with development.
_Avoid_: set, monopoly (trademark)

**Colony**:
First development level on a **Property** (replaces “house”).
_Avoid_: house, outpost

**City**:
Second development level on a **Property** (replaces “hotel”).
_Avoid_: hotel, metropolis

**Mortgage**:
Temporary lien on a **Property** for cash; **Rent** is not collected while mortgaged.
_Avoid_: loan, lien

**Rent**:
Fee paid when landing on another **Player**’s developed **Property**.
_Avoid_: toll, fare

**Spaceport**:
Railroad-style spaces whose **Rent** rises with how many a **Player** owns.
_Avoid_: railroad, station

## Cards, jail, and trade

**Random event card**:
A drawn card from the “chance”-style deck (space-themed random events).
_Avoid_: chance card, community chest

**Social admin card**:
A drawn card from the second deck (administrative / social effects).
_Avoid_: community chest

**Interstellar prison**:
Jail equivalent: a **Player** may be sent here and must pay or roll to leave.
_Avoid_: jail, brig

**Auction**:
Buying an unowned **Property** when the current **Player** declines purchase.
_Avoid_: bid war

**Pending purchase**:
Server-persisted Buy / Decline decision after landing on an unowned **Property**; blocks end turn and further rolls until resolved, and restores the prompt after reload.
_Avoid_: buy modal state (client-only)

**Trade**:
Negotiated exchange of cash, **Properties**, or cards between **Players**.
_Avoid_: deal, swap

## Meta

**Turn** (board sense):
One **Player**’s roll-and-move cycle on the **Board**; distinct from platform **Game** lifecycle.
_Avoid_: round (when you mean full lap)

**Action**:
An authoritative, serializable step applied by `reduceGalactopoly` on server and clients (`roll`, `buyProperty`, `endTurn`, etc.).

**seq**:
Monotonic `actionSeq` on game state; one increment per applied action.

**Presentation**:
Wire-only metadata on actions (`movementReplays`, `playerEvents`, `landingAction`) for token animation and event log; not stored in DO/KV.

**Player event history**:
Capped newest-first log of `playerEvents` kept on game state (`playerEventHistory`) so a reload can restore the event log UI. Distinct from ephemeral presentation on a single action.

**Lottery**:
Shared pot funded by play; a **Player** may win it on certain outcomes.
_Avoid_: jackpot, pool

**Bankruptcy**:
Elimination when a **Player** cannot pay debts; their assets return to the bank flow.
_Avoid_: bust, out
