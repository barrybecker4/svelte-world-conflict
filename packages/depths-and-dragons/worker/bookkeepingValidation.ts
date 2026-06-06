import type { BookkeepingDiff } from '@dnd/game-core/bookkeeping/schema';
import type { MovementIntent, PlayerBeatPlan } from '@dnd/game-core/turn/plan/playerBeatPlan';
import { isEffectivelyNoMovement } from '@dnd/game-core/turn/plan/playerBeatPlan';
import type { MovementResolutionSource } from '@dnd/game-core/turn/apply/applyPlayerBeatPlan';
import { connectionKey } from '@dnd/game-core/map/directions/mapDirections';
import type { CharacterSheet, GameRecord } from '@dnd/game-core/types';
import type { GameDifficulty } from '@dnd/game-core/game/difficulty';
import type { ResolvedRoll } from '@dnd/game-core/dice/resolveRolls';
import { resolveSheetKey } from '@dnd/game-core/sheet/sheetKeys';
import { resolvePcDamageTargetSheetKey } from '@dnd/game-core/sheet/combat/pcDamageSync';
import { normalizeBeatPlanDoorStates } from '@dnd/game-core/turn/doors/applyDoorStatesFromBeatPlan';
import { mergeBeatPlanDoorStatesIntoPlan } from '@dnd/game-core/turn/doors/beatPlanDoors';
import { pcAttackRollCount } from '@dnd/game-core/turn/combat/combatBeatPlanUtils';
import { getScenarioById } from '@dnd/game-core/scenario/scenarios';
import { isPrimaryCompletionGateSatisfied } from '@dnd/game-core/scenario/primaryCompletionGate';
import { isBlueprintMode } from '@dnd/game-core/level/levelState';
import type { ExplorationMap } from '@dnd/game-core/types';

function hasStairsLandmark(map: ExplorationMap, locationId: string): boolean {
    return map.landmarks?.[locationId]?.some((lm) => lm.kind === 'stairs') ?? false;
}
export interface BookkeepingValidationWarning {
    code: string;
    message: string;
}

export interface BookkeepingValidationContext {
    sheets?: Record<string, CharacterSheet>;
    beatPlan?: PlayerBeatPlan;
    game?: GameRecord;
    anchorSlot?: number;
    /** Parsed movementIntent from client map UI in this batch. */
    clientMovementIntent?: MovementIntent;
    /** How movement was resolved this beat (client map is an expected fallback). */
    movementSource?: MovementResolutionSource;
    /** Beat plan already merged split groups before bookkeeping ran. */
    regroupAlreadyApplied?: boolean;
    /** Party groups at bookkeeping time; regroup is a no-op when <= 1. */
    partyGroupCount?: number;
    difficulty?: GameDifficulty;
    resolvedRolls?: ResolvedRoll[];
    oocOnlyBeat?: boolean;
    /** When true, skip checks that require sheet-sync deltas (run before sheet-sync). */
    skipSheetDeltaChecks?: boolean;
}

/** Structured checks only — compare beat plan to bookkeeping JSON. */
export function validateBookkeepingDiff(
    narrative: string,
    diff: BookkeepingDiff,
    ctx: BookkeepingValidationContext = {}
): BookkeepingValidationWarning[] {
    const warnings: BookkeepingValidationWarning[] = [];

    const beatPlan = ctx.beatPlan;
    if (!beatPlan) return warnings;

    if (
        ctx.clientMovementIntent &&
        isEffectivelyNoMovement(beatPlan.movement) &&
        ctx.movementSource !== 'clientMovementIntent'
    ) {
        warnings.push({
            code: 'client_movement_intent_beat_plan_mismatch',
            message:
                'Client map movementIntent present but beat plan movement is { status: "none" }'
        });
    }

    const plannedCasts = beatPlan.spellCasts ?? [];
    const hasSpellSlotUse = diff.deltas.some((d) => d.spellSlotUse !== undefined);

    if (
        !ctx.skipSheetDeltaChecks &&
        plannedCasts.length > 0 &&
        !hasSpellSlotUse &&
        !diff.deltas.some((d) => d.longRest)
    ) {
        warnings.push({
            code: 'spell_cast_planned_no_slot_delta',
            message: 'Player beat plan lists spellCasts but bookkeeping has no spellSlotUse'
        });
    }

    const sheets = ctx.sheets;
    if (!ctx.skipSheetDeltaChecks) {
        for (const cast of plannedCasts) {
            const castKey = sheets ? resolveSheetKey(sheets, cast.sheetId) : String(cast.sheetId);
            const matched = diff.deltas.some((d) => {
                if (d.spellSlotUse?.level !== cast.spellLevel) return false;
                if (!sheets) return String(d.sheetId) === cast.sheetId;
                const deltaKey = resolveSheetKey(sheets, d.sheetId);
                return deltaKey === castKey;
            });
            if (!matched) {
                warnings.push({
                    code: 'spell_cast_plan_mismatch',
                    message: `Beat plan spellCast for sheet ${cast.sheetId} L${cast.spellLevel} has no matching spellSlotUse delta`
                });
            }
        }
    }

    if (beatPlan.partyLayout?.regroup && !diff.partyRegroup) {
        const groupCount = ctx.partyGroupCount ?? 1;
        const regroupAlreadyHandled = ctx.regroupAlreadyApplied === true || groupCount <= 1;
        if (!regroupAlreadyHandled) {
            warnings.push({
                code: 'regroup_planned_not_in_diff',
                message: 'Player beat plan requested party regroup but bookkeeping omitted partyRegroup'
            });
        }
    }

    const plannedDoors = beatPlan.doorStates ?? [];
    if (plannedDoors.length > 0) {
        const bookkeepingDoors = diff.mapUpdate?.doorStates ?? [];
        for (const planned of plannedDoors) {
            const key = connectionKey(planned.from.trim(), planned.to.trim());
            const matched = bookkeepingDoors.some(
                (d) => connectionKey(d.from.trim(), d.to.trim()) === key
            );
            if (!matched) {
                warnings.push({
                    code: 'door_state_planned_not_in_diff',
                    message: `Beat plan doorStates ${planned.from}<->${planned.to} open=${planned.open} missing from bookkeeping mapUpdate.doorStates`
                });
            }
        }
    }

    if (ctx.game && ctx.beatPlan && ctx.anchorSlot != null && ctx.resolvedRolls) {
        const expected = mergeBeatPlanDoorStatesIntoPlan(
            ctx.game,
            ctx.beatPlan,
            ctx.anchorSlot,
            ctx.resolvedRolls
        ).plan;
        const expectedDoors = normalizeBeatPlanDoorStates(ctx.game, expected.doorStates).filter(
            (d) => d.open
        );
        if (expectedDoors.length > 0) {
            const bookkeepingDoors = diff.mapUpdate?.doorStates ?? [];
            for (const planned of expectedDoors) {
                const key = connectionKey(planned.from.trim(), planned.to.trim());
                const matched = bookkeepingDoors.some(
                    (d) =>
                        connectionKey(d.from.trim(), d.to.trim()) === key && d.open === planned.open
                );
                if (!matched) {
                    warnings.push({
                        code: 'door_states_missing_after_door_open_beat',
                        message:
                            `Beat plan or resolved checks opened ${planned.from}<->${planned.to} but bookkeeping mapUpdate.doorStates is missing ` +
                            `[{ "from": "${planned.from}", "to": "${planned.to}", "open": true }]`
                    });
                }
            }
        }
    }

    if (!ctx.skipSheetDeltaChecks && ctx.sheets && ctx.beatPlan && ctx.resolvedRolls?.length) {
        const plannedById = new Map(ctx.beatPlan.rolls.map((r) => [r.id, r]));
        for (const resolved of ctx.resolvedRolls) {
            if (resolved.kind !== 'damage' || resolved.skipped || resolved.total <= 0) continue;
            const planned = plannedById.get(resolved.id);
            if (!planned) continue;
            const sheetKey = resolvePcDamageTargetSheetKey(ctx.sheets, planned, plannedById);
            if (!sheetKey) continue;
            const hasHpDelta = diff.deltas.some((d) => {
                if (resolveSheetKey(ctx.sheets!, d.sheetId) !== sheetKey) return false;
                return d.hp?.current !== undefined;
            });
            if (!hasHpDelta) {
                warnings.push({
                    code: 'pc_damage_roll_no_hp_delta',
                    message: `Resolved PC damage roll ${resolved.id} for sheet ${sheetKey} has no matching hp delta`
                });
            }
        }
    }

    const plannedDefeats = beatPlan.defeatedEntities ?? [];
    if (plannedDefeats.length > 0) {
        const bookkeepingDefeats = new Set(
            (diff.mapUpdate?.entityStates ?? [])
                .filter((e) => e.state === 'defeated')
                .map((e) => e.entityId.trim())
        );
        for (const entityId of plannedDefeats) {
            const id = entityId.trim();
            if (!id) continue;
            if (!bookkeepingDefeats.has(id)) {
                warnings.push({
                    code: 'defeated_entities_planned_not_in_diff',
                    message: `Beat plan defeatedEntities includes "${id}" but bookkeeping mapUpdate.entityStates is missing state "defeated" for that id`
                });
            }
        }
    }

    if (
        ctx.resolvedRolls?.length &&
        pcAttackRollCount(beatPlan) > 0 &&
        plannedDefeats.length === 0
    ) {
        const plannedById = new Map(beatPlan.rolls.map((r) => [r.id, r]));
        const pcAttackHit = ctx.resolvedRolls.some((r) => {
            if (r.kind !== 'attack' || !r.hit) return false;
            return plannedById.get(r.id)?.sheetId != null;
        });
        const pcDamageCount = ctx.resolvedRolls.filter(
            (r) => r.kind === 'damage' && !r.skipped && r.total > 0
        ).length;
        const hasDefeatedInDiff = (diff.mapUpdate?.entityStates ?? []).some(
            (e) => e.state === 'defeated'
        );
        if (pcAttackHit && pcDamageCount > 0 && !hasDefeatedInDiff) {
            warnings.push({
                code: 'defeated_entities_missing_after_combat',
                message:
                    'PC attack and damage rolls resolved this beat but bookkeeping mapUpdate.entityStates has no defeated monsters — emit state "defeated" for each slain blueprint monster id'
            });
        }
    }

    const scenario = ctx.game ? getScenarioById(ctx.game.dnd.scenarioId) : undefined;
    const update = diff.objectiveUpdate;
    const primaryGateUnmet =
        ctx.game &&
        scenario?.primaryCompletionGate &&
        !isPrimaryCompletionGateSatisfied(ctx.game, scenario.primaryCompletionGate);

    if (primaryGateUnmet && update?.primaryComplete) {
        warnings.push({
            code: 'objectives_complete_primary_premature',
            message: `Primary objective "${scenario!.primaryObjective.id}" cannot complete yet — omit primaryComplete until the PRIMARY COMPLETION GATE in SCENARIO OBJECTIVES is satisfied`
        });
    }

    const plannedObjectives = beatPlan.objectivesComplete ?? [];
    if (plannedObjectives.length > 0) {
        const completedSubquests = new Set(
            [
                ...(update?.subquestComplete ? [update.subquestComplete.trim()] : []),
                ...(update?.subquestCompleteIds ?? []).map((id) => id.trim())
            ].filter(Boolean)
        );
        for (const objectiveId of plannedObjectives) {
            const id = objectiveId.trim();
            if (!id) continue;
            if (scenario && id === scenario.primaryObjective.id) {
                if (primaryGateUnmet) {
                    warnings.push({
                        code: 'objectives_complete_primary_premature',
                        message: `Beat plan objectivesComplete includes primary "${id}" but the completion gate is not satisfied — omit primaryComplete and remove this id from objectivesComplete`
                    });
                    continue;
                }
                if (!update?.primaryComplete) {
                    warnings.push({
                        code: 'objectives_complete_planned_not_in_diff',
                        message: `Beat plan objectivesComplete includes primary "${id}" but bookkeeping objectiveUpdate.primaryComplete is missing`
                    });
                }
                continue;
            }
            if (!completedSubquests.has(id)) {
                warnings.push({
                    code: 'objectives_complete_planned_not_in_diff',
                    message: `Beat plan objectivesComplete includes "${id}" but bookkeeping objectiveUpdate.subquestComplete is missing that id`
                });
            }
        }
    }

    if (ctx.game && !isBlueprintMode(ctx.game)) {
        const map = ctx.game.dnd.explorationMap;
        for (const entry of diff.mapUpdate?.discover ?? []) {
            const connectFrom = entry.connectFrom?.trim();
            if (!connectFrom || !map?.locations[connectFrom]) continue;
            if (!hasStairsLandmark(map, connectFrom)) continue;
            if (!entry.levelDelta) {
                warnings.push({
                    code: 'discover_missing_level_delta',
                    message: `mapUpdate.discover "${entry.id}" connects from "${connectFrom}" (stairs landmark) but levelDelta is missing — use "down", "up", or "same"`
                });
            } else if (entry.levelDelta === 'same') {
                warnings.push({
                    code: 'discover_level_delta_same_with_stairs',
                    message: `mapUpdate.discover "${entry.id}" has levelDelta "same" but connectFrom "${connectFrom}" has a stairs landmark — use "down" or "up" for vertical travel`
                });
            }
        }
    }

    return warnings;
}

export function formatBookkeepingCorrectionBlock(
    warnings: BookkeepingValidationWarning[]
): string {
    if (warnings.length === 0) return '';
    return (
        '\n\nCORRECTION REQUIRED (fix your JSON; output only valid JSON):\n' +
        warnings.map((w) => `- ${w.message}`).join('\n')
    );
}
