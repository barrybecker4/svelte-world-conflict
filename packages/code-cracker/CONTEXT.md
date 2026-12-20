# Code Cracker

One **Master** locks a secret **Pattern**; **Guessers** race to crack it on private boards.

Platform terms: [multiplayer-framework/CONTEXT.md](../multiplayer-framework/CONTEXT.md). Map: [CONTEXT-MAP.md](../../CONTEXT-MAP.md).

Lobby join mode is **slots** (**Choose seat** for Master or Guesser). Friends join with the 4-character **Room code**.

## Language

**Master**:
The seat that sets and locks the **Secret** and reviews / auto-scores **Guess** rows.
_Avoid_: codemaker (in UI copy), host (when role is meant)

**Guesser**:
A seat that submits **Guess** rows against the locked **Secret**.
_Avoid_: codebreaker (in UI copy), player (when role is meant)

**Secret** / **Pattern**:
The hidden color sequence of length **Positions** drawn from the active **Palette**.
_Avoid_: code (ambiguous), solution

**Guess**:
One full row of pegs submitted by a **Guesser**; scored only after Submit (and Master auto-score / timeout).

**Positions**:
Number of pegs in the **Secret** and each **Guess** (3–7).

**Palette**:
The ordered set of available colors for this match (first N of up to 7 swatches).

**Traditional scoring**:
Feedback as black/white **counts** only (right color+position vs right color wrong position).

**Easy scoring** / **Enhanced scoring**:
Per-peg black/white borders derived from the **Secret** (more information than traditional). UI label is **Enhanced scoring**; stored as `scoringMode: 'easy'`.

**Consistency check**:
Optional room assist for **Guessers**: before Submit, **Validate** treats the draft as if it were the **Secret** and shows which prior black/white scores would still match. Soft advisory only (Submit never blocked). Does not use easy peg-mark diffs.

**Auto-score**:
Applying the true score from the stored **Secret** (Master click or review timer).

**Easy AI pacing**:
An Easy AI **Guesser** never gets more than one **Guess** ahead of the slowest human Guesser still playing, and sometimes ignores feedback. Medium and Hard AI are not paced.
