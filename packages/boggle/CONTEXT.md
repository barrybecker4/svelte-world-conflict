# Word Shake

Multiplayer word search on a shared 4×4 letter grid. Uses the shared multiplayer platform for sync and persistence.

Platform terms: [multiplayer-framework/CONTEXT.md](../multiplayer-framework/CONTEXT.md). Map: [CONTEXT-MAP.md](../../CONTEXT-MAP.md). Lobby join mode is **single** (**Join game**). Friends join with the 4-character **Room code**.

## Language

**Board**:
The 4×4 grid of standard commercial letter-dice faces (same distribution as the Hasbro Boggle boxed game) shown to all players for the session.
_Avoid_: grid only (when meaning the visible board)

**Round**:
One timed session on a single **Board** from lobby start through score reveal.
_Avoid_: hand, level

**Word submission**:
A **Player** enters a word by dragging a path across the **Board**, tapping letters then Add/Enter, or typing in the text input; valid words append to their private list during play.
_Avoid_: guess, answer

**Duplicate word**:
A word found by two or more **Players**; standard commercial scoring rules (as in the Hasbro Boggle boxed game) award no points to anyone for that word.
_Avoid_: shared word

**Breakdown**:
Per-**Player** list of submitted words with validity, duplicate status, and points after the timer ends.
_Avoid_: scorecard

**Leaderboard**:
Final totals after scoring; highest score wins the session.
_Avoid_: standings

**Answer key**:
The complete list of dictionary-valid words formable on the **Board**, revealed after the **Round** ends.
_Avoid_: solution list, cheat sheet

**Rematch**:
A new game created from a completed game that copies seats, host, `maxPlayers`, round duration, and board size. Idempotent via `rematchGameId` on the source game. Solo rematches auto-start. Multiplayer rematches open a short lobby; each seated human **arrives** when they open the rematch page, and the game auto-starts once every named human seat has arrived (`rematchArrivedSlots`). The results screen offers rematch as soon as scores are revealed (`ACTIVE` + `RESULTS` is promoted to COMPLETED). Other players see **Join rematch** once `rematchGameId` is set; clients stay subscribed through COMPLETED so that link arrives. Uses shared `createRematchRouteKit` (see multiplayer-framework **Rematch**).
