# Nomic

A mutable-rules party game: **Players** earn **Points** by passing **Proposals** that add, amend, or repeal **Standing rules** written in a small DSL; **Votes** and **Turn order** gate who may propose next. Uses the shared multiplayer platform for sync and persistence.

Platform terms: [multiplayer-framework/CONTEXT.md](../multiplayer-framework/CONTEXT.md). Map: [CONTEXT-MAP.md](../../CONTEXT-MAP.md).

## Language

**Standing rule**:
A persisted rule with a title and DSL body that fires on game events while it remains in force.
_Avoid_: law, card

**Rule** (DSL sense):
The when/who/then structure inside a **Standing rule** or **Proposal**, not a generic programming rule.
_Avoid_: policy, regulation

**Proposal**:
A motion to change the ruleset (add, repeal, amend, flip mutability, or execute one-off effects) open for **Vote**.
_Avoid_: motion, bill

**Proposal queue**:
FIFO backlog of submitted **Proposals** waiting their turn after the active one closes.
_Avoid_: stack, backlog (generic)

**Vote**:
Each **Player**’s `FOR`, `AGAINST`, or `ABSTAIN` on the active **Proposal**.
_Avoid_: ballot, poll

**Turn order**:
Rotating list of **Players** who may open the next **Proposal** when none is active.
_Avoid_: rotation, seat order

**Points**:
Score tracked per **Player**; rules and proposals may award or remove them.
_Avoid_: score (when you mean the Nomic currency), coins

**Game event**:
Something the rules engine reacts to (proposal passed/failed, turn advanced, points changed, dice rolled).
_Avoid_: webhook, message

**Dice roll**:
A random outcome event some **Standing rules** listen for.
_Avoid_: roll (when not random)
