# Depths & Dragons

Unofficial 5e-style multiplayer adventure with an LLM game master: structured turns produce validated JSON that the server applies to maps, objectives, and character sheets. Uses the shared multiplayer platform plus a dedicated session worker for LLM calls.

Platform terms: [multiplayer-framework/CONTEXT.md](../multiplayer-framework/CONTEXT.md). Pure-rules terms (@dnd/game-core): [dnd-game-core/CONTEXT.md](../dnd-game-core/CONTEXT.md). Map: [CONTEXT-MAP.md](../../CONTEXT-MAP.md). Implementation guardrails: [AGENTS.md](./AGENTS.md).

Lobby join mode is **slots** (**Choose seat**, then character setup). Friends join with the 4-character **Room code**.

## Structured turn

**Beat**:
One debounced batch of player chat that runs through the full structured turn pipeline.
_Avoid_: message batch, tick

**Structured turn**:
A **Beat** resolved by Zod-validated LLM JSON and deterministic server apply—not prose parsing in application code.
_Avoid_: round (generic), chat turn

**Player beat plan**:
First LLM JSON in the pipeline: doors, movement, rolls, party layout, spell casts; applied before narrative.
_Avoid_: beat plan (ambiguous), plan phase

**Player beat plan finalizer**:
Pure game-core seam that turns a raw **Player beat plan** into the server-ready plan (client movement, door enrich, regroup, combat roll injection) and owns door apply timing across beat / movement / bookkeeping.
_Avoid_: prepareBeatPlan (legacy name), beat-plan ensure helpers (internals)

**Narrative**:
Second LLM output: DM prose for display and chat; not authoritative for saved state.
_Avoid_: story, flavor text (as state source)

**Bookkeeping**:
Third LLM JSON for world state: map updates, entity states, objectives.
_Avoid_: world diff (in conversation)

**Bookkeeping diff**:
The validated bookkeeping payload shape the server merges into adventure state.
_Avoid_: patch, delta (when sheet changes are meant)

**Sheet sync**:
Fourth LLM JSON for per-character changes (HP, inventory, currency, etc.).
_Avoid_: character update, sheet diff

**Deltas**:
Per-character changes emitted by **Sheet sync**.
_Avoid_: inventory patch (generic)

**OOC beat**:
Out-of-character **Beat**; beat plan may be skipped—bookkeeping and sheet sync must still emit explicit JSON.
_Avoid_: meta beat, chat-only turn

**WWIK beat**:
OOC **Beat** triggered by the "What would I know?" control: server runs a knowledge skill check, lore RAG, and a chat-only answer—no map movement.
_Avoid_: recall check (ambiguous), knowledge turn

**Bookkeeping policy**:
Server guards that strip or enforce LLM fields after validation (fail closed); not repair from narrative text.
_Avoid_: sanitizer (generic)

**Bookkeeping integrity**:
Pure game-core seam: soft-validate **Bookkeeping diff** against the **Player beat plan**, enforce **Bookkeeping policy**, run combat/objective/TPK merges, then apply. LLM generate/correct and **Sheet sync** stay in the session worker.
_Avoid_: bookkeeping pipeline (ambiguous with the four-call turn), apply sandwich

## World and party

**Blueprint**:
Authored map/scenario layout data loaded into a run.
_Avoid_: level file, map json

**Level**:
Runtime map state (tiles, transitions, entities) during play.
_Avoid_: scene, zone (unless defined elsewhere)

**Entity state**:
Runtime status of a map entity (e.g. defeated); bookkeeping is source of truth.
_Avoid_: HP on map (when character sheet is meant)

**Scenario**:
The adventure definition (locations, hooks, win conditions).
_Avoid_: campaign file, module

**Objective**:
Tracked progress or win condition updated via bookkeeping.
_Avoid_: quest flag, goal

**Party layout**:
How the party is split or grouped on the map; regroup must come from beat-plan JSON, not chat keywords.
_Avoid_: formation, group split

**Companion**:
Named traveling NPC attached to a party group until dismissed or dead; not a PC seat. Recruited via bookkeeping `companionUpdate`.
_Avoid_: hireling slot, party member (when PC seat is meant)

**Companion sheet**:
GM-only full character sheet for a **Companion**; never broadcast to clients. Updated via **Sheet sync** **Deltas**.
_Avoid_: NPC tab, shared sheet

**Force**:
Aggregate troop body (militia, army, warband) with headcount/quality/morale; no per-soldier sheets. Managed via bookkeeping `forceUpdate`.
_Avoid_: companion army, NPC swarm (as individual sheets)

**Known fact**:
Player-visible discovery fragment about a **Companion** or **Force** (inquiry unlocks); not full sheet stats.
_Avoid_: revealed sheet, fog unlock (map sense)

**Movement intent**:
Structured map UI payload for where a character moves; applied with beat plan, not inferred from free text.
_Avoid_: click path, drag move

## Characters and persistence

**Character sheet**:
Per-PC stats, inventory, and resources; updated via **Sheet sync** **Deltas**.
_Avoid_: stat block (paper sense)

**Pending level-up**:
Server state when XP crosses a threshold but mechanical level/HP/choices are not yet applied; keyed by sheetId on saved adventure state.
_Avoid_: level queue, XP pause

**Level-up ceremony**:
Guided UI flow for the leveling player (HP, ASI, spell picks); commits explicit **Deltas** via deterministic server handler—not sheet-sync LLM.
_Avoid_: level modal, OOC level-up

**Level-up commit**:
Validated ceremony choice applied as `SheetDelta[]` through `applySheetDelta`.
_Avoid_: level confirm API (generic)

**Saved adventure state**:
Persisted D&D run data for a **Game** (map, party, sheets)—distinct from the platform **Game state** blob term.
_Avoid_: save, blob

## Related decisions

- [0001-llm-only-game-state](docs/adr/0001-llm-only-game-state.md)
- [0002-dnd-game-core-boundary](docs/adr/0002-dnd-game-core-boundary.md)
- [0003-structured-turn-pipeline](docs/adr/0003-structured-turn-pipeline.md)
- [0004-llm-json-normalization-in-worker](docs/adr/0004-llm-json-normalization-in-worker.md)
- [0005-level-up-ceremony](docs/adr/0005-level-up-ceremony.md)
