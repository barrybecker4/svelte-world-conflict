# Tic-Tac-Toe

Minimal two-player grid game used as a **Game package** template: thin rules layer on the shared multiplayer platform (KV, notify, open games, waiting room).

Platform terms: [multiplayer-framework/CONTEXT.md](../multiplayer-framework/CONTEXT.md). Map: [CONTEXT-MAP.md](../../CONTEXT-MAP.md).

Lobby join mode is **slots** (**Choose seat** for X or O). Friends join with the 4-character **Room code**.

## Language

**Board**:
The 3×3 grid of **Cells** that holds **Marks** for one match.
_Avoid_: grid (in player-facing copy), field

**Cell**:
One square on the **Board**, addressed by row and column.
_Avoid_: square, tile, position (when index is meant)

**Mark**:
An X or O placed on a **Cell** by the active **Player** on their **Turn**.
_Avoid_: piece, token, symbol

**Turn**:
The phase in which one **Player** may place a single **Mark**; alternates X and O.
_Avoid_: move (when you mean the whole turn), round

**Place**:
The sole in-game action: put your **Mark** on an empty **Cell**.
_Avoid_: move, play

**Winner**:
The **Player** who completes three **Marks** in a row, column, or diagonal.
_Avoid_: victor, champion

**Draw**:
A finished match with no **Winner** and no empty **Cells** left.
_Avoid_: tie, stalemate
