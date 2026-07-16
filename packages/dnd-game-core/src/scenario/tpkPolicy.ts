import type { BookkeepingDiff } from '../bookkeeping/schema';
import type { ResolvedRoll } from '../dice/resolveRolls';
import type { GameDifficulty } from '../game/types';
import { resolveDifficulty } from '../game/difficulty';
import { collectPcDamageBySheet } from '../sheet/combat/pcDamageSync';
import { resolveSheetKey } from '../sheet/sheetKeys';
import type { GameRecord, Scenario } from '../types';
import type { PlayerBeatPlan } from '../turn/plan/playerBeatPlan';

/** TPK = Total Party Killed */
export interface TpkPolicyOptions {
    difficulty?: GameDifficulty;
    /** HP before this beat's damage — preferred over live sheet HP when damage was applied early. */
    hpAtTurnStart?: Record<string, number>;
    beatPlan?: PlayerBeatPlan;
    resolvedRolls?: ResolvedRoll[];
}

/**
 * Authoritative PC HP for TPK checks: turn-start HP minus resolved PC-targeting damage.
 * Ignores LLM hp.current deltas so a hallucinated 0 HP cannot end the adventure.
 */
export function authoritativeProjectedPcHp(
    game: GameRecord,
    options: Pick<TpkPolicyOptions, 'hpAtTurnStart' | 'beatPlan' | 'resolvedRolls'> = {}
): Map<string, number> {
    const projected = new Map<string, number>();
    for (const [key, sheet] of Object.entries(game.dnd.sheets)) {
        projected.set(key, options.hpAtTurnStart?.[key] ?? sheet.hp.current);
    }

    const beatPlan = options.beatPlan;
    const resolvedRolls = options.resolvedRolls;
    if (!beatPlan || !resolvedRolls?.length) {
        return projected;
    }

    const damageBySheet = collectPcDamageBySheet(game, beatPlan, resolvedRolls);
    for (const [sheetKey, damage] of damageBySheet) {
        const start = projected.get(sheetKey);
        if (start === undefined) continue;
        projected.set(sheetKey, Math.max(0, start - damage));
    }
    return projected;
}

export function allPcsAtZeroHpAuthoritative(
    game: GameRecord,
    options: Pick<TpkPolicyOptions, 'hpAtTurnStart' | 'beatPlan' | 'resolvedRolls'> = {}
): boolean {
    const pcKeys = Object.keys(game.dnd.sheets);
    if (pcKeys.length === 0) return false;
    const projected = authoritativeProjectedPcHp(game, options);
    return pcKeys.every(key => (projected.get(key) ?? 1) <= 0);
}

/**
 * Effective PC HP for detecting "someone might be down" — starts from authoritative
 * (combat-roll-derived) HP, then lets this beat's own sheet-sync/bookkeeping deltas pull it
 * DOWN further (never up). This is a one-directional trust: an LLM claim that a PC dropped to
 * 0 from a non-combat cause (drowning, falling, poison, …) is allowed to make the game MORE
 * cautious about ending the adventure, but a claim that PCs are fine is never used to override
 * real combat damage, and a claim of death is never sufficient on its own to END the adventure
 * (mergeTpkObjectiveIfNeeded / the tpk-allow check below still require authoritative combat HP).
 */
export function effectiveProjectedPcHp(
    game: GameRecord,
    diff: BookkeepingDiff,
    options: Pick<TpkPolicyOptions, 'hpAtTurnStart' | 'beatPlan' | 'resolvedRolls'> = {}
): Map<string, number> {
    const projected = authoritativeProjectedPcHp(game, options);
    for (const delta of diff.deltas ?? []) {
        if (delta.hp?.current === undefined) continue;
        const key = resolveSheetKey(game.dnd.sheets, String(delta.sheetId));
        if (!key) continue;
        const current = projected.get(key);
        if (current === undefined) continue;
        if (delta.hp.current < current) {
            projected.set(key, delta.hp.current);
        }
    }
    return projected;
}

function scenarioHasTpkCondition(scenario: Scenario | undefined): boolean {
    return scenario?.failureConditions?.some(c => c.id === 'tpk') ?? false;
}

function isTpkFailureUpdate(update: NonNullable<BookkeepingDiff['objectiveUpdate']>): boolean {
    if (!update.scenarioFailed) return false;
    const id = update.failureConditionId?.trim();
    return !id || id === 'tpk';
}

function stripScenarioFailedFields(diff: BookkeepingDiff): BookkeepingDiff {
    const update = diff.objectiveUpdate;
    if (!update) return diff;
    const { scenarioFailed: _f, failureConditionId: _fc, ...rest } = update;
    const hasOther =
        Boolean(rest.objectiveReveal) ||
        (rest.objectiveRevealIds?.length ?? 0) > 0 ||
        (rest.customObjectivesAdd?.length ?? 0) > 0 ||
        Boolean(rest.primaryComplete) ||
        Boolean(rest.subquestComplete) ||
        (rest.subquestCompleteIds?.length ?? 0) > 0;
    return {
        ...diff,
        objectiveUpdate: hasOther ? rest : undefined
    };
}

/** True when some PCs are down (effective HP <= 0) and at least one still has HP (survivors can revive allies). */
export function hasPartialPartyDeath(
    game: GameRecord,
    diff: BookkeepingDiff,
    options: Pick<TpkPolicyOptions, 'hpAtTurnStart' | 'beatPlan' | 'resolvedRolls'> = {}
): boolean {
    const projected = effectiveProjectedPcHp(game, diff, options);
    const hps = [...projected.values()];
    if (hps.length < 2) return false;
    return hps.some(h => h <= 0) && hps.some(h => h > 0);
}

/** True when at least one PC's effective HP (authoritative, or lower per this beat's own deltas) is <= 0. */
function hasAnyPcAtZeroEffective(
    game: GameRecord,
    diff: BookkeepingDiff,
    options: Pick<TpkPolicyOptions, 'hpAtTurnStart' | 'beatPlan' | 'resolvedRolls'> = {}
): boolean {
    const projected = effectiveProjectedPcHp(game, diff, options);
    return [...projected.values()].some(h => h <= 0);
}

/**
 * Strip unauthorized scenarioFailed. Fails closed: a single (or partial) PC death must never
 * end the adventure — survivors may attempt resurrection — regardless of whether the death came
 * from tracked combat damage or a non-combat cause (drowning, falling, poison, …) reported only
 * via sheet-sync/bookkeeping deltas.
 * - tpk / missing failure id: allowed only when every PC is at 0 HP from authoritative combat
 *   damage (never on easy). Any other case (including partial death) is stripped.
 * - Other failure ids (abandon, sapling destroyed, …): allowed only when NO PC is currently down
 *   (effective HP <= 0) this beat. A death of any kind — partial or total — is not this failure
 *   condition's business; strip it rather than risk ending the adventure on a single PC death.
 */
export function stripUnauthorizedScenarioFailure(
    diff: BookkeepingDiff,
    game: GameRecord,
    options: TpkPolicyOptions = {}
): { diff: BookkeepingDiff; stripped: boolean } {
    const update = diff.objectiveUpdate;
    if (!update?.scenarioFailed) {
        return { diff, stripped: false };
    }

    if (isTpkFailureUpdate(update)) {
        const difficulty = options.difficulty ?? resolveDifficulty(game.dnd);
        const tpkSatisfied = difficulty !== 'easy' && allPcsAtZeroHpAuthoritative(game, options);
        if (tpkSatisfied) {
            return { diff, stripped: false };
        }
        return { diff: stripScenarioFailedFields(diff), stripped: true };
    }

    if (hasAnyPcAtZeroEffective(game, diff, options)) {
        return { diff: stripScenarioFailedFields(diff), stripped: true };
    }

    return { diff, stripped: false };
}

/** Inject scenarioFailed/tpk when every PC is at 0 HP on medium/hard (authoritative HP only). */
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
    if (!allPcsAtZeroHpAuthoritative(game, options)) return diff;

    return {
        ...diff,
        objectiveUpdate: {
            ...diff.objectiveUpdate,
            scenarioFailed: true,
            failureConditionId: 'tpk'
        }
    };
}
