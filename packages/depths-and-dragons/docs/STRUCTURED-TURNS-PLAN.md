# Structured turns — implementation plan

Replace natural-language interpretation in TypeScript with **LLM-produced, Zod-validated JSON**. The server applies mechanics deterministically (pathfinding, dice, spell-slot caps, XP policy) and does not “repair” DM prose with regex or other string heuristics.

**Agent rule:** See [../AGENTS.md](../AGENTS.md) — bookkeeping JSON is the only source of truth for HP, inventory, map entity state, objectives, and XP triggers. TypeScript may _react_ to structured fields (e.g. award XP when `entityStates` becomes `defeated`); it must not _derive_ those fields from narration.

**Code:** `worker/DndSessionDO.ts`, `worker/dmTurn/runDmTurn.ts`, structured turn modules in `@dnd/game-core` (see Key modules; canonical imports in [`dnd-game-core/IMPORTS.md`](../../dnd-game-core/IMPORTS.md))

---

## Turn pipeline (three LLM calls per beat)

```mermaid
sequenceDiagram
    participant P as Players
    participant DO as DndSessionDO
    participant BP as PlayerBeatPlan LLM
    participant N as Narrative LLM
    participant BK as Bookkeeping LLM

    P->>DO: chat batch (debounced)
    DO->>BP: structured JSON
    BP-->>DO: doorStates, movement, rolls, partyLayout, spellCasts
    Note over DO: validate movement, resolve rolls, apply party split/regroup
    DO->>N: stream GM prose (+ SERVER ROLLS, map context)
    N-->>DO: narrative
    DO->>BK: structured BookkeepingDiff
    BK-->>DO: deltas, mapUpdate, events
    Note over DO: enforceBookkeepingPolicy, apply diff
```

| Phase | Call               | Output                       | Server apply                                                                                                                                             |
| ----- | ------------------ | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | **PlayerBeatPlan** | `PlayerBeatPlan`             | Door states (`applyDoorStatesFromBeatPlan`), movement (`validateAndResolveMovement`), rolls (`resolveRollsFromPlan`), party (`applyPartyLayoutFromPlan`) |
| 2     | **Narrative**      | Prose (+ optional `<IMAGE>`) | Chat tail; early map apply when movement accepted                                                                                                        |
| 3     | **Bookkeeping**    | `BookkeepingDiff`            | `enforceBookkeepingPolicy` → `applyBookkeepingDiff`; objectives via `objectiveUpdate` in diff                                                            |

**OOC-only beats** skip beat-plan and strip most on-map bookkeeping (`visualEntities` and travel/discovery `mapUpdate` fields). The bookkeeping LLM reads player turns and narrative from its user prompt and must emit explicit `deltas`, `mapUpdate.entityStates`, or `objectiveUpdate` — the server does not infer OOC intent from text.

**Companions and forces:** Named traveling NPCs use bookkeeping `companionUpdate` (GM sheets in `dnd.companionSheets`, hidden from clients). Armies/militias use `forceUpdate` aggregates (count/morale; no soldier sheets). Both auto-follow the party group after PC movement. Soft caps apply (~8 companions, ~5 forces). Never invent an admin “roster panel” — recruit/dismiss/raise/disband only via these JSON fields.

**Emergency dev flag:** `DND_SKIP_BEAT_PLAN=true` skips the beat-plan LLM (empty plan). Movement is **not** inferred from player chat — use map UI `movementIntent` or fix beat-plan prompts when `movement_beat_plan_missing` appears in logs.

---

## Phases (done)

### Phase 1 — Beat plan

- `@dnd/game-core/turn/plan/playerBeatPlan`, `@dnd/game-core/turn/apply/applyPlayerBeatPlan`, `worker/playerBeatPlanPrompts.ts`
- Wired in `worker/dmTurn/runDmTurn.ts` (from `DndSessionDO`) before RAG/narrative
- Removed pre-DM: `deriveOnDemandRolls`, implicit party NL, inferred doors from player batch

### Phase 2 — Bookkeeping policy

- `@dnd/game-core/bookkeeping/policy/bookkeepingPolicy` replaces narrative cross-check filters/repair passes
- Bookkeeping prompts include **AUTHORITATIVE PLAYER BEAT PLAN**
- `worker/bookkeepingValidation.ts` warns on beat-plan vs diff mismatch only

### Phase 3 — Delete NL parsers

Removed (among others): `inferMapUpdate.ts`, `deriveOnDemandRolls.ts`, `hpBookkeeping` / `sheetBookkeeping` repair, `applyImplicitParty.ts`, NL movement parsers (`inferTravelDirection`, level-transition text match), `partyRegroupIntent`, `playerCombatIntent`, spell-slot message regex guard.

**Kept intentionally:**

- `@dnd/game-core/party/partyLayoutFromText` — partition helpers for structured splits (validates beat-plan JSON strings)
- `@dnd/game-core/bookkeeping/policy/filterBookkeepingXp` — strips XP/level from bookkeeping JSON on normal beats (inside `enforceBookkeepingPolicy`)
- Structured roll merges after policy: `combatDefeatSync`, `pcDamageSync`, `tpkPolicy`

### Phase 4 — Docs and observability

- This doc, `PLAN.md` decision log, README turn/dice sections
- Session worker log phases below (`LOG_LEVEL=INFO` locally, `WARN` in production)

### Phase 5 — Client map movement metadata

- `ChatMessage.movementIntent` and WebSocket `chat.movementIntent` carry structured compass steps or level transitions from the exploration map UI
- Map exit / level-transition buttons send intent via `mapClientMovement.ts`; chat text stays human-readable for the log and LLM
- Server applies client intent first, then beat-plan movement (`movement_client_intent` log); no NL fallback after plan is `none`
- Beat-plan prompt includes `CLIENT MAP MOVEMENT` when present

---

## Observability (`[DndSession:{gameId}]`)

Filter worker logs by `gameId` and `phase`. Warnings usually mean the LLM output was trimmed to match policy or beat plan.

| Phase                                | Level | When                                                                               |
| ------------------------------------ | ----- | ---------------------------------------------------------------------------------- |
| `beat_plan_done`                     | info  | Beat plan finished; fields: `ms`, `rolls`, `skipped`, `threadId`                   |
| `beat_plan_failed`                   | warn  | Beat-plan LLM/parse failed; empty plan used                                        |
| `beat_plan_party_change`             | info  | Split or regroup from plan                                                         |
| `movement_client_intent`             | info  | Map UI sent `movementIntent`; structured resolution applied                        |
| `movement_client_intent_ignored`     | warn  | Client intent present but beat plan/resolution did not move                        |
| `movement_beat_plan_missing`         | info  | No structured movement this beat (non-OOC)                                         |
| `movement_blocked`                   | warn  | Validated movement rejected                                                        |
| `movement_applied_early`             | info  | Map updated before narrative                                                       |
| `rolls_resolved`                     | info  | Server dice from `beatPlan.rolls`                                                  |
| `spell_slot_use_stripped`            | warn  | Bookkeeping `spellSlotUse` not authorized by beat plan / slots                     |
| `party_regroup_stripped`             | warn  | `partyRegroup` without `partyLayout.regroup`                                       |
| `blueprint_movement_stripped`        | warn  | Bookkeeping tried map movement in blueprint mode after beat plan moved party       |
| `bookkeeping_done`                   | info  | Includes `policyStripped` when any policy strip ran                                |
| `bookkeeping_validation`             | warn  | Beat-plan vs diff mismatch (also WS warning to clients)                            |
| `beat_plan_validation`               | warn  | Beat-plan JSON incomplete after LLM retry (also `sessionWorkerWarning` to clients) |
| `beat_plan_validation_final`         | warn  | Finalized beat plan still missing door/movement fields after enrichment            |
| `door_states_applied_from_beat_plan` | info  | Door states applied from beat plan (beat-plan or movement phase)                   |
| `door_states_merged_from_checks`     | info  | Server injected doorStates from successful check + single blocked exit             |
| `door_states_gated_on_roll`          | info  | Deferred doorStates applied after roll resolution                                  |

---

## Key modules

| Path                                                     | Role                                                      |
| -------------------------------------------------------- | --------------------------------------------------------- |
| `@dnd/game-core/turn/plan/playerBeatPlan`                | Zod schema + parse                                        |
| `@dnd/game-core/turn/apply/applyPlayerBeatPlan`          | Apply plan server-side                                    |
| `worker/playerBeatPlanPrompts.ts`                        | Beat-plan LLM prompts                                     |
| `@dnd/game-core/bookkeeping/policy/bookkeepingPolicy`    | Post-bookkeeping enforcement                              |
| `@dnd/game-core/level/resolvePlayerMovement`             | Re-exports movement types + `resolveMovementFromBeatPlan` |
| `@dnd/game-core/level/movement/beatPlanMovementResolver` | Structured beat-plan / client-intent movement             |
| `@dnd/game-core/map/view/mapClientMovement`              | Build `movementIntent` from map buttons                   |
| `@dnd/game-core/turn/plan/clientMovementIntent`          | Parse batch intents for server + prompts                  |

---

## Follow-ups (not blocking)

- Advantage/disadvantage, NPC-initiated rolls, player `/roll` (see README).
