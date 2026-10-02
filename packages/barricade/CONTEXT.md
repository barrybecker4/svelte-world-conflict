# Barricade

Two players race pawns across a walled board. The first to set a pawn on an opponent home wins.

Platform terms: [multiplayer-framework/CONTEXT.md](../multiplayer-framework/CONTEXT.md). Map: [CONTEXT-MAP.md](../../CONTEXT-MAP.md).

## Language

**Pawn**:
One of the two pieces a player moves on their turn.
_Avoid_: piece, token, man

**Home**:
A player's pair of starting squares. The opponent scores by landing a pawn on either one.
_Avoid_: base, goal, nest

**Wall**:
A barrier covering two adjacent edges, upright or flat, placed after a pawn move.
_Avoid_: fence, barricade (the game), block

**Turn**:
A pawn move followed by one wall, unless that move lands on an opponent home and ends the game.
_Avoid_: round, ply
