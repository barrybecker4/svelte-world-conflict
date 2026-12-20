# Matchwise

Real-time multiplayer pattern-matching card game for 1–12 players. Platform terms: [multiplayer-framework/CONTEXT.md](../multiplayer-framework/CONTEXT.md). Map: [CONTEXT-MAP.md](../../CONTEXT-MAP.md). Lobby join mode is **single** (**Join game**). Friends join with the 4-character **Room code**.

## Language

**Match**:
A valid **triad** — three cards where each trait (count, glyph, hue, fill) is either all alike or all different across the three cards.

_Avoid_: “set”, “Set”

**Triad**:
Three cards selected together for a claim.

_Avoid_: “set”

**Board**:
The face-up cards currently in play (12–20 cards).

**Practice**:
A solo session with the same rules and scoring, labeled non-competitive in the UI.

**Claim**:
Submitting a triad to the server; the first valid claim wins the race.

**End condition**:
Mutually exclusive create-time mode that decides how a game finishes: **classic** (deck empty and no matches remain), **timed** (whole-game countdown), or **first-to-N** (first player to N valid claims).

**Timed round**:
An end condition where the game ends at `endsAt`; winners are highest score (ties allowed).

**First to N**:
An end condition where the first player to reach N **valid claims** wins. If the board is exhausted first, fall back to highest score.

**Hint level**:
Shared teaching setting for the table: `off`, `pulse` (match-exists affordance), `nudge` (highlight one card after a miss), `partial` (triad list with 2 cards + `?`), or `reveal` (full triad list). Discrete packages, not cumulative.

**Post-miss coaching**:
Claimer-only feedback after an invalid claim: trait failure chips plus an example valid triad from the board (preferring overlap with the selected cards). Independent of hint level.

**Rematch**:
A new game created from a completed game that copies seats, host, `maxPlayers`, and settings. Idempotent via `rematchGameId` on the source game. Solo rematches auto-start. Multiplayer rematches open a short lobby; each seated human **arrives** when they open the rematch page, and the game auto-starts once every named human seat has arrived (`rematchArrivedSlots`). Uses shared `createRematchRouteKit` (see multiplayer-framework **Rematch**).

**Game summary**:
End-of-game recap of the winner(s) and each player's valid claim count, invalid claim count, and final score.

**Deck**:
The remaining shuffled cards not yet face-up on the board.

**Board slot**:
A fixed grid position on the board. Removing a card leaves an empty slot (`null`) until a replacement is dealt into that position.

**Claim event**:
Server-recorded result of a submitted triad (`lastClaim` / `recentClaims`), including claimer, card ids, and whether the claim was valid. `recentClaims` is a capped ring of recent events so clients can animate rapid claims in order; `lastClaim` is the latest entry.

**Found match history**:
Per-player log of successful matches (`foundMatchesBySlot`), shown in the scoreboard when hovering or clicking a player name.
