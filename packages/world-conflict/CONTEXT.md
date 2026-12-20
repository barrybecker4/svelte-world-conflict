# World Conflict

Risk-inspired territorial strategy: regions, faith economy, temples, and turn-limited combat on a generated map. Uses the shared multiplayer platform for sync and persistence; this glossary is rules and UI only.

Platform terms: [multiplayer-framework/CONTEXT.md](../multiplayer-framework/CONTEXT.md). Map: [CONTEXT-MAP.md](../../CONTEXT-MAP.md).

## Session setup

**Open games list**:
The home-screen browse view of joinable games still in setup (`PENDING`); not the in-progress board.
_Avoid_: lobby (when you mean this list specifically; see **Waiting room**)

**Waiting room**:
Pre-start screen for one setup game: configure **Player slots**, settings, 4-character **Room code** invite, and start when ready. Lobby join mode is **slots** (**Choose seat**).
_Avoid_: lobby (when you mean this screen), game room

**Player slot**:
A seat in the **Waiting room** before play begins (`Off`, `Set`, `Open`, or `AI`).
_Avoid_: player index (in conversation), seat number

## Map and economy

**Region**:
A map territory owned by a **Player** (or **Neutral**); holds **Soldiers** and may contain a **Temple**.
_Avoid_: territory, country, province

**Neutral**:
An unowned **Region** (and its **Temple** if present) that any active **Player** may **Conquer**.
_Avoid_: barbarian, NPC region

**Temple**:
A special **Region** that spawns **Soldiers** each **Turn** and accepts **Faith** spending for **Recruit** and **Elemental upgrade**.
_Avoid_: shrine, monument

**Faith**:
Spendable currency (☯) earned and spent on recruits, combat rewards, and temple upgrades.
_Avoid_: gold, mana, resources

**Soldier**:
The unit counted on a **Region**; used for **Move**, **Attack**, and combat resolution.
_Avoid_: army, troop, unit (generic)

**Recruit**:
Purchasing additional **Soldiers** at a **Temple** with **Faith** (escalating cost within the same **Turn**).
_Avoid_: reinforce, draft

## Turn and combat

**Action**:
An authoritative game transition applied by the server and replayed by clients (`armyMove`, `build`, `endTurn`). One action per command step; broadcast as `gameAction` with monotonic **seq**.
_Avoid_: command (implementation detail), move (player-facing **Move**)

**seq** (`actionSeq`):
Monotonic counter on persisted game state; each applied **Action** increments it. Clients resync via `gameSnapshot` on gap.
_Avoid_: version, tick

**Turn**:
One active **Player**’s phase with a fixed **Move** budget; ends with **End turn** (faith income, temple spawns, next slot).
_Avoid_: round (see **Round**)

**Round**:
A full cycle in which every active **Player** has taken a **Turn**; `turnNumber` advances after a complete **Round**.
_Avoid_: epoch, cycle

**Move**:
One action from the per-**Turn** budget (relocate **Soldiers** between regions or **Attack**); not the platform **Game** concept.
_Avoid_: action point, step

**End turn**:
The command that closes the current **Turn** and applies end-of-turn income and spawns.
_Avoid_: pass, done

**Attack**:
Combat between adjacent regions resolved with dice; may result in **Conquer**.
_Avoid_: battle (when you mean the attack action), fight

**Conquer**:
Winning an **Attack** so the **Region** changes owner; conquering **Soldiers** cannot **Move** again that **Turn**.
_Avoid_: capture, occupy

**Elemental upgrade**:
A **Temple** imbue (Water, Fire, Earth, Air) that modifies income, combat, defense, or extra **Moves**.
_Avoid_: enchantment, buff
