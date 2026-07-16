import { applyBookkeepingDiff } from '../apply/applyBookkeepingDiff';
import {
    enforceBookkeepingPolicy,
    stripOocObjectiveCompletions,
    type BookkeepingPolicyStats
} from '../policy/bookkeepingPolicy';
import type { BookkeepingDiff } from '../schema';
import type { PlayerMovementResolution } from '../../level/resolvePlayerMovement';
import { pickOocAllowedMapUpdate } from '../../map/applyGameMapUpdate';
import { mergeObjectiveCompletionsIntoBookkeepingDiff } from '../../scenario/objectiveSync';
import { stripUnmetPrimaryCompletion } from '../../scenario/primaryCompletionGate';
import { getScenarioById } from '../../scenario/scenarios';
import { mergeTpkObjectiveIfNeeded, stripUnauthorizedScenarioFailure } from '../../scenario/tpkPolicy';
import { adjustCountedMonsterDefeatsInDiff } from '../../sheet/combat/combatPresenceSync';
import { mergeCombatDefeatsIntoBookkeepingDiff } from '../../sheet/combat/combatDefeatSync';
import { captureHpAtTurnStart, mergePcDamageIntoBookkeepingDiff } from '../../sheet/combat/pcDamageSync';
import type { LevelUpChange } from '../../sheet/progression/levelAdvancement';
import {
    appendXpAwardEvent,
    applyXpAndLevelUps,
    captureAwardSnapshot,
    computeAutoXpAwards,
    type XpAward
} from '../../sheet/progression/autoXpAward';
import { levelUpsFromBookkeepingDeltas } from '../../sheet/progression/levelUpsFromDeltas';
import type { ChatMessage, GameRecord, Scenario } from '../../types';
import type { BookkeepingIntegrityContext } from './types';

export interface ApplyBookkeepingIntegrityInput {
    game: GameRecord;
    diff: BookkeepingDiff;
    ctx: BookkeepingIntegrityContext;
    threadId: string;
    narrative?: string;
    playerTurns?: string;
    validatedMovement?: PlayerMovementResolution;
    movementAlreadyApplied?: boolean;
    hpAtTurnStart?: Record<string, number>;
    scenario?: Scenario;
    now?: number;
    userBatch?: ChatMessage[];
    /** Clear bookkeeping levelTransition after external prep (worker). */
    stripBookkeepingLevelTransition?: boolean;
    /** Runs after policy/merges, before applyBookkeepingDiff (e.g. blueprint level generation). */
    beforeApply?: (
        appliedDiff: BookkeepingDiff,
        game: GameRecord
    ) => BookkeepingDiff | void | Promise<BookkeepingDiff | void>;
}

export interface BookkeepingIntegrityResult {
    appliedDiff: BookkeepingDiff;
    policyStats: BookkeepingPolicyStats;
    combatDefeatEntityIds: string[];
    pcDamageSheetIds: string[];
    autoAwards: XpAward[];
    levelUps: LevelUpChange[];
    awardedKeys: string[];
}

/** Soft-validate separately; this owns policy → merges → apply → XP. */
export async function applyBookkeepingIntegrity(
    input: ApplyBookkeepingIntegrityInput
): Promise<BookkeepingIntegrityResult> {
    const { game, ctx, threadId } = input;
    const beatPlan = ctx.beatPlan;
    const userBatch = input.userBatch ?? [];
    const {
        oocOnlyBeat,
        oocKnowledgeBeat,
        resolvedRolls,
        difficulty,
        anchorSlot
    } = ctx;
    const narrative = input.narrative ?? '';
    const playerTurns = input.playerTurns ?? '';
    const validatedMovement = input.validatedMovement;
    const movementAlreadyApplied = input.movementAlreadyApplied;
    const hpAtTurnStart = input.hpAtTurnStart ?? captureHpAtTurnStart(game);
    const now = input.now ?? Date.now();
    const scenario = input.scenario ?? getScenarioById(game.dnd.scenarioId);

    const { diff: policyDiff, stats: policyStats } = enforceBookkeepingPolicy(input.diff, game, beatPlan, {
        oocOnlyBeat,
        oocKnowledgeBeat,
        userBatch,
        anchorSlot,
        resolvedRolls
    });

    let appliedDiff = oocOnlyBeat
        ? {
              ...policyDiff,
              mapUpdate: pickOocAllowedMapUpdate(policyDiff.mapUpdate),
              visualEntities: undefined
          }
        : policyDiff;

    const combatDefeatMerge = mergeCombatDefeatsIntoBookkeepingDiff(
        appliedDiff,
        game,
        beatPlan,
        resolvedRolls,
        threadId,
        { oocOnlyBeat }
    );
    appliedDiff = combatDefeatMerge.diff;

    appliedDiff = mergeObjectiveCompletionsIntoBookkeepingDiff(appliedDiff, scenario, beatPlan, game);
    const primaryGate = stripUnmetPrimaryCompletion(appliedDiff, game, scenario);
    appliedDiff = primaryGate.diff;
    if (primaryGate.stripped) {
        policyStats.sanitizedObjective = true;
    }

    // After objective merge may re-introduce completions; strip again for OOC beats.
    const oocObjectives = stripOocObjectiveCompletions(appliedDiff, { oocOnlyBeat, oocKnowledgeBeat });
    appliedDiff = oocObjectives.diff;
    if (oocObjectives.stripped) {
        policyStats.strippedOocObjectiveCompletion = true;
        policyStats.sanitizedObjective = true;
    }

    const pcDamageMerge = mergePcDamageIntoBookkeepingDiff(appliedDiff, game, beatPlan, resolvedRolls, {
        difficulty,
        hpAtTurnStart
    });
    appliedDiff = pcDamageMerge.diff;

    const tpkOpts = { difficulty, hpAtTurnStart, beatPlan, resolvedRolls };
    const tpkStrip = stripUnauthorizedScenarioFailure(appliedDiff, game, tpkOpts);
    appliedDiff = tpkStrip.diff;
    if (tpkStrip.stripped) {
        policyStats.sanitizedObjective = true;
    }

    appliedDiff = mergeTpkObjectiveIfNeeded(appliedDiff, game, scenario, tpkOpts);

    if (input.beforeApply) {
        const next = await input.beforeApply(appliedDiff, game);
        if (next) appliedDiff = next;
    }

    if (input.stripBookkeepingLevelTransition && appliedDiff.mapUpdate?.levelTransition) {
        appliedDiff = {
            ...appliedDiff,
            mapUpdate: { ...appliedDiff.mapUpdate, levelTransition: undefined }
        };
    }

    appliedDiff = adjustCountedMonsterDefeatsInDiff(game, appliedDiff, beatPlan, resolvedRolls);

    const awardSnapshot = captureAwardSnapshot(game);
    applyBookkeepingDiff(game, appliedDiff, now, threadId, {
        narrative,
        playerTurns,
        oocOnlyBeat,
        validatedMovement,
        movementAlreadyApplied,
        beatPlan,
        userBatch
    });

    const autoAwards = computeAutoXpAwards(game, awardSnapshot, {
        threadId,
        diff: appliedDiff,
        scenario
    });
    const { levelUps, awardedKeys } = applyXpAndLevelUps(game, autoAwards);
    const allLevelUps = [...levelUps, ...levelUpsFromBookkeepingDeltas(game, appliedDiff.deltas)];

    if (awardedKeys.length > 0) {
        appendXpAwardEvent(game, autoAwards, now, threadId);
    }

    return {
        appliedDiff,
        policyStats,
        combatDefeatEntityIds: combatDefeatMerge.entityIds,
        pcDamageSheetIds: pcDamageMerge.appliedSheetIds,
        autoAwards,
        levelUps: allLevelUps,
        awardedKeys
    };
}
