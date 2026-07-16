import { applyBookkeepingDiff } from '../../bookkeeping/apply/applyBookkeepingDiff';
import {
    enforceBookkeepingPolicy,
    stripOocObjectiveCompletions,
    type BookkeepingPolicyStats
} from '../../bookkeeping/policy/bookkeepingPolicy';
import type { BookkeepingDiff } from '../../bookkeeping/schema';
import type { ResolvedRoll } from '../../dice/resolveRolls';
import { resolveDifficulty } from '../../game/difficulty';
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
import type { PlayerBeatPlan } from '../plan/playerBeatPlan';

export interface StructuredBookkeepingApplyInput {
    game: GameRecord;
    diff: BookkeepingDiff;
    beatPlan: PlayerBeatPlan;
    userBatch?: ChatMessage[];
    presentSlots: number[];
    threadId: string;
    oocOnlyBeat?: boolean;
    oocKnowledgeBeat?: boolean;
    narrative?: string;
    playerTurns?: string;
    validatedMovement?: PlayerMovementResolution;
    movementAlreadyApplied?: boolean;
    resolvedRolls?: ResolvedRoll[];
    partyRegrouped?: boolean;
    hpAtTurnStart?: Record<string, number>;
    scenario?: Scenario;
    now?: number;
    /** Clear bookkeeping levelTransition after external prep (worker). */
    stripBookkeepingLevelTransition?: boolean;
    /** Runs after policy/merges, before applyBookkeepingDiff (e.g. blueprint level generation). */
    beforeApply?: (
        appliedDiff: BookkeepingDiff,
        game: GameRecord
    ) => BookkeepingDiff | void | Promise<BookkeepingDiff | void>;
}

export interface StructuredBookkeepingApplyResult {
    appliedDiff: BookkeepingDiff;
    policyStats: BookkeepingPolicyStats;
    combatDefeatEntityIds: string[];
    pcDamageSheetIds: string[];
    autoAwards: XpAward[];
    levelUps: LevelUpChange[];
    awardedKeys: string[];
}

export async function applyStructuredBookkeepingPhase(
    input: StructuredBookkeepingApplyInput
): Promise<StructuredBookkeepingApplyResult> {
    const {
        game,
        beatPlan,
        userBatch = [],
        presentSlots,
        threadId,
        oocOnlyBeat,
        oocKnowledgeBeat,
        narrative = '',
        playerTurns = '',
        validatedMovement,
        movementAlreadyApplied,
        resolvedRolls = [],
        hpAtTurnStart = captureHpAtTurnStart(game),
        now = Date.now()
    } = input;

    const scenario = input.scenario ?? getScenarioById(game.dnd.scenarioId);
    const difficulty = resolveDifficulty(game.dnd);
    const anchorSlot = presentSlots[0];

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
