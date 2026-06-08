# ADR 0005: Level-up ceremony (deterministic commit)

## Status

Accepted

## Context

XP awards are automatic and server-side. Previously, crossing an XP threshold immediately bumped level, HP, and spell slots, with class feature picks deferred to OOC chat and sheet-sync LLM guesses.

Players need guided choices (HP, ASI, spells) at level thresholds without blocking the whole table.

## Decision

1. **Defer mechanical level-up** until a per-player **Level-up ceremony** completes.
2. Store **`pendingLevelUps`** on `DndGameState` (keyed by sheetId).
3. **Ceremony commits** produce validated **`SheetDelta[]`** applied via `applySheetDelta` — not LLM-inferred from chat.
4. **Only the leveling player** is gated (chat/actions blocked until ceremony completes).
5. **Sheet-sync LLM** must not apply level, HP max, spellAdd, featureAdd, or abilityAdd for sheets with pending ceremonies (policy strip).
6. Broadcast **`levelUpPending`** / **`levelUpCommitted`** WebSocket events plus system chat for pending notice and celebration.

## Consequences

- Level/HP/ASI/spell changes are explicit, testable, and auditable in event log.
- Sheet-sync prompts stay focused on combat/loot beats; level-up beats use ceremony UI + commit handler.
- Multi-level XP jumps enqueue ceremonies one level at a time.

## Alternatives considered

- **OOC + sheet-sync only:** Rejected — unstructured, regex-prone, poor UX.
- **Whole-table pause:** Rejected — blocks other players unnecessarily.
