# Fermi Showdown

Party game of order-of-magnitude estimation: each **Round** asks a **Fermi question**, players submit **Submissions**, then discuss, **Reveal** the **Truth**, and score **Calibration** plus accuracy. Uses the shared multiplayer platform for sync and persistence.

Platform terms: [multiplayer-framework/CONTEXT.md](../multiplayer-framework/CONTEXT.md). Map: [CONTEXT-MAP.md](../../CONTEXT-MAP.md).

Lobby join mode is **single** (**Join game**). Friends join with the 4-character **Room code**. The host waits until every seat is filled.

## Language

**Fermi question**:
A prompt with a hidden numeric **Truth** on a log-scale axis (category, difficulty, optional unit).
_Avoid_: trivia question, riddle

**Round**:
One question cycle from answering through reveal; `roundIndex` counts within the session.
_Avoid_: hand, level

**Phase**:
Where the session is in the current **Round** (`ANSWERING`, `DISCUSSION`, `REVEAL`, or between rounds).
_Avoid_: stage, step

**Submission**:
A **Player**’s point estimate plus low–high **Estimate interval** on the log scale.
_Avoid_: guess only (when interval is required), answer

**Estimate interval**:
The declared low–high range around the point estimate (scored for coverage).
_Avoid_: confidence band, bracket

**Discussion**:
Phase after submissions close where players debate before **Reveal**.
_Avoid_: chat phase

**Reveal**:
Phase that shows the **Truth**, scoring breakdown, and updated totals.
_Avoid_: answer phase, show answer

**Truth**:
The authoritative numeric answer for the current **Fermi question** (hidden until **Reveal**).
_Avoid_: correct answer, solution

**Calibration**:
Interval scoring (Winkler-style) rewarding ranges that cover the **Truth** without being too wide.
_Avoid_: confidence score (generic)

**Round breakdown**:
Per-**Player** accuracy and calibration points for the just-finished **Round**.
_Avoid_: scorecard, results table

**Leaderboard**:
Running totals across **Rounds**; highest cumulative score wins the session.
_Avoid_: standings, ranking
