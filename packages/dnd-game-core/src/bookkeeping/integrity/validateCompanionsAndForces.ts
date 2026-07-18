import type { BookkeepingDiff } from '../schema';
import { MAX_ACTIVE_COMPANIONS } from '../../companion/constants';
import { countActiveCompanions } from '../../companion/applyCompanionUpdate';
import { MAX_ACTIVE_FORCES } from '../../force/constants';
import { countActiveForces } from '../../force/applyForceUpdate';
import type { BookkeepingValidationContext, BookkeepingValidationWarning } from './types';

export function validateCompanionsAndForces(
    diff: BookkeepingDiff,
    ctx: BookkeepingValidationContext
): BookkeepingValidationWarning[] {
    const warnings: BookkeepingValidationWarning[] = [];
    const game = ctx.game;
    const companionUpdate = diff.companionUpdate;
    const forceUpdate = diff.forceUpdate;

    if (companionUpdate?.recruit?.length) {
        for (const entry of companionUpdate.recruit) {
            if (!entry.name?.trim()) {
                warnings.push({
                    code: 'companion_recruit_missing_name',
                    message: `companionUpdate.recruit id "${entry.id}" is missing a name`
                });
            }
        }
        if (game) {
            const existingActive = countActiveCompanions(game);
            const newIds = new Set(
                companionUpdate.recruit
                    .map(r => r.id.trim())
                    .filter(id => id && game.dnd.companions?.byId[id]?.status !== 'active')
            );
            if (existingActive + newIds.size > MAX_ACTIVE_COMPANIONS) {
                warnings.push({
                    code: 'companion_soft_cap',
                    message: `Active companions would exceed soft cap of ${MAX_ACTIVE_COMPANIONS} — dismiss someone or use forceUpdate for unnamed groups`
                });
            }
        }
        if (companionUpdate.recruit.length >= 5) {
            warnings.push({
                code: 'companion_use_force_instead',
                message:
                    'Many companions recruited at once — prefer forceUpdate for unnamed armies/militias; keep companionUpdate for named individuals'
            });
        }
    }

    for (const id of companionUpdate?.dismiss ?? []) {
        if (game && !game.dnd.companions?.byId[id.trim()]) {
            warnings.push({
                code: 'companion_unknown_id',
                message: `companionUpdate.dismiss references unknown id "${id}"`
            });
        }
    }
    for (const id of companionUpdate?.death ?? []) {
        if (game && !game.dnd.companions?.byId[id.trim()]) {
            warnings.push({
                code: 'companion_unknown_id',
                message: `companionUpdate.death references unknown id "${id}"`
            });
        }
    }

    if (forceUpdate?.create?.length) {
        for (const entry of forceUpdate.create) {
            if (!Number.isFinite(entry.count)) {
                warnings.push({
                    code: 'force_create_missing_count',
                    message: `forceUpdate.create id "${entry.id}" is missing a valid count`
                });
            }
        }
        if (game) {
            const existingActive = countActiveForces(game);
            const newIds = new Set(
                forceUpdate.create
                    .map(r => r.id.trim())
                    .filter(id => id && game.dnd.forces?.byId[id]?.status !== 'active')
            );
            if (existingActive + newIds.size > MAX_ACTIVE_FORCES) {
                warnings.push({
                    code: 'force_soft_cap',
                    message: `Active forces would exceed soft cap of ${MAX_ACTIVE_FORCES} — disband or merge forces first`
                });
            }
        }
    }

    for (const entry of [...(forceUpdate?.adjustCount ?? []), ...(forceUpdate?.casualties ?? [])]) {
        if (game && !game.dnd.forces?.byId[entry.id.trim()]) {
            warnings.push({
                code: 'force_unknown_id',
                message: `forceUpdate references unknown id "${entry.id}"`
            });
        }
    }
    for (const id of forceUpdate?.disband ?? []) {
        if (game && !game.dnd.forces?.byId[id.trim()]) {
            warnings.push({
                code: 'force_unknown_id',
                message: `forceUpdate.disband references unknown id "${id}"`
            });
        }
    }

    return warnings;
}
