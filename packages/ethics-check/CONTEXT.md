# Ethics Check

Party game of moral dilemmas: each player holds a **Hand** of **Dilemma** cards and a secret **Reply**. On your turn you ask another player a dilemma aiming for an answer that matches your Reply. Players may **Challenge** answers they think are dishonest. With three or more humans the table casts a **Verdict vote** after written pleas; a tied vote is broken by the rule-based **Judge**. Whenever exactly two humans remain (including after someone leaves mid-match) the Judge rules every Challenge instead of a vote. If a leave would leave only one human, the match ends with no winner. First empty hand after a matching Reply wins.

Uses the shared multiplayer platform for sync and persistence. Lobby join mode is **single** (**Join game**). Friends join with the 4-character **Room code**. Host may start once at least two seats are named (2–12).

## Content rating

Host checks one or more **Content ratings** when creating a game: **Everyone**, **Teen**, **Mature**, **Risqué**. The deck includes only Dilemmas whose rating is checked. **Risqué** is adult party content (explicit sex, crude language, dark taboos among consenting adults). Default lobby selection is Everyone, Teen, and Mature.

## Language

**Dilemma**:
A moral question card with tags and a content rating.
_Avoid_: Scruples card, question card (when Dilemma is meant)

**Tag**:
A topic label on a Dilemma. Hosts may filter the deck by one or more tags; a card matches if it has any selected tag. Catalog tags: honesty, family, work, money, relationships, sexual, civic, politics, cultural, religious, immigration, friendship, privacy, digital, AI, health, medical, mental health, end of life.
_Avoid_: category (when Tag is meant), genre

**Reply**:
Secret Yes / No / Depends card the Asking player hopes to match.
_Avoid_: answer card, target

**Asking player**:
The player whose turn it is to choose a Dilemma and target.
_Avoid_: questioner (ok colloquially), dealer

**Answering player**:
The player chosen to answer the Dilemma.
_Avoid_: target only

**Depends reason**:
Required written explanation when the answer is Depends.
_Avoid_: excuse (prefer reason)

**Challenge**:
Claim that the Answering player was not honest, with a written **Challenge reason**. Eligible players may **Accept** instead of challenging. After a matching Reply, the Asking player does not challenge; other eligible players may still Challenge. After a miss, the Asking player still gets the first chance. When nobody can Challenge, the result stays on screen until the Asking player continues. When only one eligible player still needs to challenge or accept, they have **20 seconds** before the game auto-accepts them and continues.
_Avoid_: accuse

**Accept**:
Let the Answering player's answer stand without challenging it. The opposite of **Challenge** in the challenge window.
_Avoid_: Pass

**Defense**:
Written reply from the Answering player during a Challenge.
_Avoid_: plea (use for Challenger rebuttal)

**Verdict vote**:
Simultaneous Sincere / Bluff ballot after Challenge pleas (3+ human tables). The Answering player does not vote; their sincerity is the question. The Challenger does not vote either; their Challenge counts as one Bluff vote. A tied tally is broken by the **Judge**.
_Avoid_: halo/pitchfork (classic theme; use Sincere/Bluff in UI)

**Judge**:
Rule-based AI that issues the Sincere / Bluff verdict whenever exactly two humans remain, and that breaks tied Verdict votes on larger tables. Does not ask, answer, Challenge, or hold a Hand. Catalog Dilemmas carry nested `judge` priors (virtuous answer, temptation, expected mix) beside `tags` / `rating`.
_Avoid_: AI player (when a racing seat is meant)

**Duration**:
Host-chosen game length at create time: **Short**, **Normal** (default), or **Long**. Controls how many Dilemma cards each player is dealt, scaled by player count (for example 3 players get 3 / 4 / 5 cards; 12 players get 1 / 2 / 3).
_Avoid_: length (when Duration is meant), rounds

**Hand**:
A player's remaining Dilemma cards. Opening hand size depends on player count and **Duration**.
_Avoid_: deck (deck is the shared draw pile)
