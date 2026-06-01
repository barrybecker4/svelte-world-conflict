import type { BookkeepingDiff } from '@dnd/game-core/bookkeeping/bookkeeping';
import type { MovementIntent, PlayerBeatPlan } from '@dnd/game-core/turn/playerBeatPlan';
import { isEffectivelyNoMovement } from '@dnd/game-core/turn/playerBeatPlan';
import type { MovementResolutionSource } from '@dnd/game-core/turn/applyPlayerBeatPlan';
import { connectionKey } from '@dnd/game-core/map/mapDirections';
import type { CharacterSheet, GameRecord } from '@dnd/game-core/types';
import type { GameDifficulty } from '@dnd/game-core/difficulty';
import type { ResolvedRoll } from '@dnd/game-core/dice/resolveRolls';
import { resolveSheetKey } from '@dnd/game-core/sheet/sheetKeys';
import { resolvePcDamageTargetSheetKey } from '@dnd/game-core/sheet/pcDamageSync';
import { normalizeBeatPlanDoorStates } from '@dnd/game-core/turn/applyDoorStatesFromBeatPlan';
import { mergeDoorStatesIntoBeatPlan } from '@dnd/game-core/turn/doorStateSync';
import { pcAttackRollCount } from '@dnd/game-core/turn/combatBeatPlanUtils';
export interface BookkeepingValidationWarning {
    code: string;
    message: string;
}

function deltaHasLootOrCurrencyChanges(deltas: BookkeepingDiff['deltas']): boolean {
    return deltas.some(
        (d) =>
            (d.inventoryAdd?.length ?? 0) > 0 ||
            d.goldAdd !== undefined ||
            d.silverAdd !== undefined ||
            d.gold !== undefined ||
            d.silver !== undefined
    );
}

/** Narrative claims items or coin were acquired (triggers bookkeeping retry, not direct state apply). */
export function narrativeClaimsLootAcquisition(narrative: string): boolean {
    const lower = narrative.toLowerCase();
    const acquisition =
        /\b(part of your inventory|added to your inventory|in your inventory|you (now )?(have|carry|possess|take|find|pick up|loot|gather|discover)|now (have|carry|possess))\b/.test(
            lower
        );
    const lootSubject =
        /\b(gold|jewels?|coins?|gp|sp|silver|treasure|journal|item|items|gear|equipment|coins)\b/.test(
            lower
        );
    return acquisition && lootSubject;
}

function playerTurnRequestsLootSheetSync(playerTurns: string): boolean {
    const lower = playerTurns.toLowerCase();
    return (
        /\b(inventory|gold|silver|gp|sp|jewels?|coins?|items?|gear)\b/.test(lower) &&
        /\b(sheet|not (yet )?in|wasn't updated|was not updated|still shows|incorrect|wrong|not updated)\b/.test(
            lower
        )
    );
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
    playerTurns?: string;
}

/** Structured checks only — compare beat plan to bookkeeping JSON. */
export function validateBookkeepingDiff(
    narrative: string,
    diff: BookkeepingDiff,
    ctx: BookkeepingValidationContext = {}
): BookkeepingValidationWarning[] {
    const warnings: BookkeepingValidationWarning[] = [];

    if (ctx.oocOnlyBeat && ctx.playerTurns) {
        const lower = ctx.playerTurns.toLowerCase();
        const playerRequestsHpSync =
            /\b(hp|hit points|health)\b/.test(lower) &&
            /\b(sheet|not updated|wasn't updated|was not updated|incorrect|wrong)\b/.test(lower);
        const hasHpDelta = diff.deltas.some((d) => d.hp?.current !== undefined);
        if (playerRequestsHpSync && !hasHpDelta) {
            warnings.push({
                code: 'ooc_sheet_hp_missing',
                message:
                    'Player OOC turn reports HP or sheet not updated — emit hp.current (and hp.max if needed) deltas for affected sheetIds using CURRENT SHEETS and the narrative'
            });
        }

        if (playerTurnRequestsLootSheetSync(ctx.playerTurns) && !deltaHasLootOrCurrencyChanges(diff.deltas)) {
            warnings.push({
                code: 'ooc_sheet_loot_missing',
                message:
                    'Player OOC turn reports inventory or currency not updated — emit inventoryAdd and/or goldAdd/silverAdd (use CURRENT SHEETS totals) for affected sheetIds when the narrative or player turn confirms the loot'
            });
        }
    }

    if (narrativeClaimsLootAcquisition(narrative) && !deltaHasLootOrCurrencyChanges(diff.deltas)) {
        warnings.push({
            code: 'loot_narrative_no_delta',
            message:
                'Narrative describes acquiring items or coin but bookkeeping has no inventoryAdd or goldAdd/silverAdd — emit deltas for witnessing sheetIds with stable item ids and amounts from the prose'
        });
    }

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

    if (plannedCasts.length > 0 && !hasSpellSlotUse && !diff.deltas.some((d) => d.longRest)) {
        warnings.push({
            code: 'spell_cast_planned_no_slot_delta',
            message: 'Player beat plan lists spellCasts but bookkeeping has no spellSlotUse'
        });
    }

    const sheets = ctx.sheets;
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
        const expected = mergeDoorStatesIntoBeatPlan(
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

    if (ctx.sheets && ctx.beatPlan && ctx.resolvedRolls?.length) {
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
