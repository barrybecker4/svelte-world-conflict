import type { BookkeepingDiff } from '@dnd/game-core/bookkeeping/schema';
import { resolveSheetKey } from '@dnd/game-core/sheet/sheetKeys';
import { resolvePcDamageTargetSheetKey } from '@dnd/game-core/sheet/combat/pcDamageSync';
import { normalizeBeatPlanDefeatedEntities } from '@dnd/game-core/sheet/combat/combatDefeatSync';
import { getActiveLevelState, isBlueprintMode } from '@dnd/game-core/level/levelState';
import { pcAttackRollCount } from '@dnd/game-core/turn/combat/combatBeatPlanUtils';
import type { BookkeepingValidationContext, BookkeepingValidationWarning } from './types';

export function validateSheetDeltas(
    diff: BookkeepingDiff,
    ctx: BookkeepingValidationContext
): BookkeepingValidationWarning[] {
    const warnings: BookkeepingValidationWarning[] = [];
    if (ctx.skipSheetDeltaChecks || !ctx.sheets || !ctx.beatPlan || !ctx.resolvedRolls?.length) {
        return warnings;
    }
    const plannedById = new Map(ctx.beatPlan.rolls.map(r => [r.id, r]));
    for (const resolved of ctx.resolvedRolls) {
        if (resolved.kind !== 'damage' || resolved.skipped || resolved.total <= 0) continue;
        const planned = plannedById.get(resolved.id);
        if (!planned) continue;
        const sheetKey = resolvePcDamageTargetSheetKey(ctx.sheets, planned, plannedById);
        if (!sheetKey) continue;
        const hasHpDelta = diff.deltas.some(d => {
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
    return warnings;
}

function plannedDefeatIds(ctx: BookkeepingValidationContext): string[] {
    const beatPlan = ctx.beatPlan;
    if (!beatPlan?.defeatedEntities?.length) return [];
    if (ctx.game && isBlueprintMode(ctx.game)) {
        return normalizeBeatPlanDefeatedEntities(ctx.game, beatPlan.defeatedEntities);
    }
    return beatPlan.defeatedEntities.map(id => id.trim()).filter(Boolean);
}

/** True when bookkeeping recorded a full defeat or a count>1 presence reduction for this instance. */
export function defeatRecordedInDiff(
    diff: BookkeepingDiff,
    entityId: string,
    game: BookkeepingValidationContext['game']
): boolean {
    const id = entityId.trim();
    if (!id) return false;
    if ((diff.mapUpdate?.entityStates ?? []).some(e => e.state === 'defeated' && e.entityId.trim() === id)) {
        return true;
    }
    if (!game || !isBlueprintMode(game)) return false;
    const levelState = getActiveLevelState(game);
    const entity = levelState?.blueprint.entities.find(e => e.kind === 'monster' && e.id === id);
    if (!entity || (entity.count ?? 1) <= 1) return false;
    const presenceKey = (entity.entityId ?? entity.id).trim();
    const roomId = entity.roomId.trim();
    return (diff.mapUpdate?.present ?? []).some(
        p => p.entityId.trim() === presenceKey && p.locationId.trim() === roomId && (p.count ?? 0) >= 1
    );
}

export function validateDefeats(
    diff: BookkeepingDiff,
    ctx: BookkeepingValidationContext
): BookkeepingValidationWarning[] {
    const warnings: BookkeepingValidationWarning[] = [];
    const beatPlan = ctx.beatPlan;
    if (!beatPlan) return warnings;

    const plannedDefeats = plannedDefeatIds(ctx);
    for (const id of plannedDefeats) {
        if (!defeatRecordedInDiff(diff, id, ctx.game)) {
            warnings.push({
                code: 'defeated_entities_planned_not_in_diff',
                message: `Beat plan defeatedEntities includes "${id}" but bookkeeping mapUpdate.entityStates is missing state "defeated" for that id`
            });
        }
    }

    if (ctx.resolvedRolls?.length && pcAttackRollCount(beatPlan) > 0 && plannedDefeats.length === 0) {
        const plannedById = new Map(beatPlan.rolls.map(r => [r.id, r]));
        const pcAttackHit = ctx.resolvedRolls.some(r => {
            if (r.kind !== 'attack' || !r.hit) return false;
            return plannedById.get(r.id)?.sheetId != null;
        });
        const pcDamageCount = ctx.resolvedRolls.filter(r => r.kind === 'damage' && !r.skipped && r.total > 0).length;
        const hasDefeatedInDiff =
            (diff.mapUpdate?.entityStates ?? []).some(e => e.state === 'defeated') ||
            (diff.mapUpdate?.present?.length ?? 0) > 0;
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
