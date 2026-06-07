import { MAX_ROLLS_PER_TURN } from '../../dice/dice';
import type { PlannedRoll } from '../../dice/resolveRolls';
import type { PlayerBeatPlan } from '../plan/playerBeatPlan';

/** Drop LLM placeholder PC attacks (no sheetId) that would duplicate server-injected rolls. */
export function stripUnanchoredPcAttackRolls(beatPlan: PlayerBeatPlan): PlayerBeatPlan {
    const stripAttackIds = new Set(
        beatPlan.rolls.filter((r) => r.kind === 'attack' && !r.sheetId).map((r) => r.id)
    );
    if (stripAttackIds.size === 0) return beatPlan;
    return {
        ...beatPlan,
        rolls: beatPlan.rolls.filter(
            (r) =>
                !stripAttackIds.has(r.id) &&
                !(r.onlyIfRollId && stripAttackIds.has(r.onlyIfRollId))
        )
    };
}

function isServerRoll(roll: PlannedRoll): boolean {
    return roll.id.startsWith('srv-');
}

function isProtectedRoll(roll: PlannedRoll): boolean {
    return isServerRoll(roll) || Boolean(roll.sheetId);
}

function rollKeepPriority(roll: PlannedRoll): number {
    if (roll.id.startsWith('srv-en-')) return 0;
    if (roll.id.startsWith('srv-pc-')) return 1;
    if (roll.sheetId) return 2;
    return 3;
}

/** Trim LLM rolls so server-injected pairs can fit within the cap. */
export function reserveRollCapacity(
    rolls: PlannedRoll[],
    slotsToReserve: number,
    max = MAX_ROLLS_PER_TURN
): PlannedRoll[] {
    const limit = Math.max(0, max - Math.max(0, slotsToReserve));
    return trimRollsToCap(rolls, limit);
}

/** Trim lowest-priority LLM rolls so server combat pairs fit within the cap. */
export function trimRollsToCap(
    rolls: PlannedRoll[],
    max = MAX_ROLLS_PER_TURN
): PlannedRoll[] {
    if (rolls.length <= max) return rolls;

    let trimmed = [...rolls];
    while (trimmed.length > max) {
        const dropIndex = trimmed.findIndex((r) => !isProtectedRoll(r));
        if (dropIndex < 0) break;
        const dropped = trimmed[dropIndex]!;
        trimmed = trimmed.filter(
            (r, i) => i !== dropIndex && r.onlyIfRollId !== dropped.id
        );
    }

    if (trimmed.length <= max) return trimmed;

    const sorted = [...trimmed].sort(
        (a, b) => rollKeepPriority(a) - rollKeepPriority(b) || 0
    );
    const keptIds = new Set<string>();
    for (const roll of sorted) {
        if (keptIds.size >= max) break;
        keptIds.add(roll.id);
    }
    return rolls.filter(
        (r) => keptIds.has(r.id) || (r.onlyIfRollId != null && keptIds.has(r.onlyIfRollId))
    );
}

/** Server and spell rolls first so resolveRolls slice keeps authoritative pairs. */
export function orderRollsForResolution(rolls: PlannedRoll[]): PlannedRoll[] {
    return [...rolls].sort((a, b) => rollKeepPriority(a) - rollKeepPriority(b));
}

export function estimateReservedRollSlots(
    enemyPairs: number,
    spellCasters: number,
    pcAttackers: number
): number {
    return (enemyPairs + spellCasters + pcAttackers) * 2;
}
