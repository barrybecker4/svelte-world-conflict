import type { BookkeepingDiff } from '../bookkeeping/schema';
import type { GameDifficulty } from '../game/difficulty';
import { resolveDifficulty } from '../game/difficulty';
import type { GameRecord, Scenario } from '../types';

/** TPK = Total Party Killed */
export interface TpkPolicyOptions {
    difficulty?: GameDifficulty;
}

function projectedHpAfterDeltas(game: GameRecord, diff: BookkeepingDiff): Map<string, number> {
    const projected = new Map<string, number>();
    for (const [key, sheet] of Object.entries(game.dnd.sheets)) {
        projected.set(key, sheet.hp.current);
    }
    for (const delta of diff.deltas ?? []) {
        const key = String(delta.sheetId);
        if (delta.hp?.current === undefined) continue;
        if (projected.has(key)) {
            projected.set(key, delta.hp.current);
        }
    }
    return projected;
}

function allPcsAtZeroHp(game: GameRecord, diff: BookkeepingDiff): boolean {
    const pcKeys = Object.keys(game.dnd.sheets);
    if (pcKeys.length === 0) return false;
    const projected = projectedHpAfterDeltas(game, diff);
    return pcKeys.every((key) => (projected.get(key) ?? 1) <= 0);
}

function scenarioHasTpkCondition(scenario: Scenario | undefined): boolean {
    return scenario?.failureConditions?.some((c) => c.id === 'tpk') ?? false;
}

/** Inject scenarioFailed/tpk when every PC is at 0 HP on medium/hard. */
export function mergeTpkObjectiveIfNeeded(
    diff: BookkeepingDiff,
    game: GameRecord,
    scenario: Scenario | undefined,
    options: TpkPolicyOptions = {}
): BookkeepingDiff {
    const difficulty = options.difficulty ?? resolveDifficulty(game.dnd);
    if (difficulty === 'easy') return diff;
    if (!scenarioHasTpkCondition(scenario)) return diff;
    if (diff.objectiveUpdate?.scenarioFailed) return diff;
    if (!allPcsAtZeroHp(game, diff)) return diff;

    return {
        ...diff,
        objectiveUpdate: {
            ...diff.objectiveUpdate,
            scenarioFailed: true,
            failureConditionId: 'tpk'
        }
    };
}
