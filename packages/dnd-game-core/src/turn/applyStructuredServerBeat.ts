import type { BookkeepingDiff } from '../bookkeeping/bookkeeping';
import {
    enforceBookkeepingPolicy,
    type BookkeepingPolicyStats
} from '../bookkeeping/bookkeepingPolicy';
import { createRng } from '../dice/dice';
import type { ResolvedRoll } from '../dice/resolveRolls';
import { resolveDifficulty } from '../difficulty';
import { hasBlueprintMapUpdateContent } from '../level/applyBlueprintMapUpdate';
import { ensureCampaignLevelsState, scenarioUsesBlueprintLevels } from '../level/levelState';
import type { PlayerMovementResolution } from '../level/resolvePlayerMovement';
import { hasMapUpdateContent } from '../map/explorationMap';
import { mergeTpkObjectiveIfNeeded } from '../scenario/tpkPolicy';
import { getScenarioById } from '../scenario/scenarios';
import {
    appendXpAwardEvent,
    applyXpAndLevelUps,
    captureAwardSnapshot,
    computeAutoXpAwards,
    type XpAward
} from '../sheet/autoXpAward';
import { mergeCombatDefeatsIntoBookkeepingDiff } from '../sheet/combatDefeatSync';
import {
    applyPcDamageFromResolvedRolls,
    captureHpAtTurnStart,
    mergePcDamageIntoBookkeepingDiff
} from '../sheet/pcDamageSync';
import { levelUpSheetFromXp, type LevelUpChange } from '../sheet/levelAdvancement';
import { resolveSheetKey } from '../sheet/sheetKeys';
import {
    applyBookkeepingDiff,
    applyValidatedPlayerMovement,
    pickOocAllowedMapUpdate
} from '../sheet/sheetUpdates';
import type { ChatMessage, GameRecord, Scenario } from '../types';
import {
    applyDoorStatesFromBeatPlan,
    normalizeBeatPlanDoorStates
} from './applyDoorStatesFromBeatPlan';
import {
    applyPartyLayoutFromPlan,
    resolveRollsFromPlan,
    validateAndResolveMovement,
    type BeatPlanPartyResult,
    type MovementResolutionResult
} from './applyPlayerBeatPlan';
import { mergeClientMovementIntoBeatPlan } from './clientMovementIntent';
import {
    checkRollsAllowDoorApply,
    mergeDoorStatesIntoBeatPlan,
    shouldDeferDoorApplyToMovementPhase
} from './doorStateSync';
import { ensureCombatMechanicsInBeatPlan } from './ensureCombatMechanicsInBeatPlan';
import { enrichBeatPlanWithInferredDoorStates } from './inferDoorStatesForBeatPlanMovement';
import type { PlayerBeatPlan } from './playerBeatPlan';

export type { BeatPlanPartyResult, MovementResolutionResult };

export interface PrepareBeatPlanOptions {
    oocOnlyBeat?: boolean;
    userBatch?: ChatMessage[];
    anchorSlot?: number;
    presentSlots?: number[];
    difficulty?: ReturnType<typeof resolveDifficulty>;
}

/** Merge client movement and infer doors; inject combat mechanics when appropriate. */
export function prepareBeatPlanForServer(
    game: GameRecord,
    rawPlan: PlayerBeatPlan,
    options: PrepareBeatPlanOptions = {}
): PlayerBeatPlan {
    const { oocOnlyBeat, userBatch, anchorSlot, presentSlots = [] } = options;
    if (oocOnlyBeat) return rawPlan;

    let plan = mergeClientMovementIntoBeatPlan(rawPlan, userBatch ?? []);
    if (anchorSlot != null) {
        plan = enrichBeatPlanWithInferredDoorStates(game, plan, anchorSlot);
    }

    if (anchorSlot == null) return plan;

    const difficulty = options.difficulty ?? resolveDifficulty(game.dnd);
    return ensureCombatMechanicsInBeatPlan(game, plan, anchorSlot, difficulty, presentSlots).plan;
}

export interface StructuredBeatPlanApplyInput {
    game: GameRecord;
    beatPlan: PlayerBeatPlan;
    userBatch?: ChatMessage[];
    presentSlots: number[];
    oocOnlyBeat?: boolean;
    scenario?: Scenario;
    /** When true, beatPlan is already finalized (post-LLM); skip prepareBeatPlanForServer. */
    skipPrepare?: boolean;
}

export interface StructuredBeatPlanApplyResult {
    beatPlan: PlayerBeatPlan;
    partyResult: BeatPlanPartyResult;
    doorsAppliedAtBeat: boolean;
}

export function applyStructuredBeatPlanPhase(
    input: StructuredBeatPlanApplyInput
): StructuredBeatPlanApplyResult {
    const { game, userBatch = [], presentSlots, oocOnlyBeat } = input;
    const anchorSlot = presentSlots[0];
    const scenario = input.scenario ?? getScenarioById(game.dnd.scenarioId);

    if (scenario && scenarioUsesBlueprintLevels(scenario)) {
        const memberSlots = Object.keys(game.dnd.sheets)
            .map((k) => parseInt(k, 10))
            .filter((n) => !Number.isNaN(n));
        ensureCampaignLevelsState(game, scenario, memberSlots);
    }

    let beatPlan = input.skipPrepare
        ? input.beatPlan
        : prepareBeatPlanForServer(game, input.beatPlan, {
              oocOnlyBeat,
              userBatch,
              anchorSlot,
              presentSlots
          });

    const partyResult = applyPartyLayoutFromPlan(game, beatPlan, userBatch);

    const deferDoors =
        !oocOnlyBeat &&
        anchorSlot != null &&
        shouldDeferDoorApplyToMovementPhase(game, beatPlan, anchorSlot);
    const doorsAppliedAtBeat =
        !oocOnlyBeat &&
        !deferDoors &&
        applyDoorStatesFromBeatPlan(game, beatPlan, presentSlots);

    return { beatPlan, partyResult, doorsAppliedAtBeat };
}

export interface StructuredMovementApplyInput {
    game: GameRecord;
    beatPlan: PlayerBeatPlan;
    userBatch?: ChatMessage[];
    presentSlots: number[];
    oocOnlyBeat?: boolean;
    hpAtTurnStart?: Record<string, number>;
    rng?: () => number;
    /** When true, skip early movement map apply (caller already applied). */
    movementAlreadyApplied?: boolean;
    /**
     * Optional hook before early movement apply (e.g. worker blueprint level generation).
     * Return false to skip early movement apply for this beat.
     */
    beforeEarlyMovementApply?: (
        validatedMovement: PlayerMovementResolution
    ) => void | Promise<void>;
}

export interface StructuredMovementApplyResult {
    beatPlan: PlayerBeatPlan;
    resolvedRolls: ResolvedRoll[];
    movementResolution: MovementResolutionResult;
    validatedMovement: PlayerMovementResolution;
    movementAlreadyApplied: boolean;
    earlyPcDamageSheetIds: string[];
    doorsAppliedAtMovement: boolean;
}

export async function applyStructuredMovementPhase(
    input: StructuredMovementApplyInput
): Promise<StructuredMovementApplyResult> {
    const {
        game,
        userBatch = [],
        presentSlots,
        oocOnlyBeat,
        hpAtTurnStart = captureHpAtTurnStart(game),
        rng = createRng(),
        movementAlreadyApplied: movementAlreadyAppliedInput = false
    } = input;

    const anchorSlot = presentSlots[0];
    let beatPlan = input.beatPlan;
    let movementAlreadyApplied = movementAlreadyAppliedInput;

    const resolvedRolls = oocOnlyBeat
        ? []
        : resolveRollsFromPlan(beatPlan, { sheets: game.dnd.sheets, rng });

    const earlyPcDamageSheetIds = oocOnlyBeat
        ? []
        : applyPcDamageFromResolvedRolls(game, beatPlan, resolvedRolls, hpAtTurnStart);

    let doorsAppliedAtMovement = false;
    if (!oocOnlyBeat && anchorSlot != null) {
        const mergeResult = mergeDoorStatesIntoBeatPlan(
            game,
            beatPlan,
            anchorSlot,
            resolvedRolls
        );
        if (mergeResult.injected.length > 0) {
            beatPlan = mergeResult.plan;
        }

        const defer = shouldDeferDoorApplyToMovementPhase(game, beatPlan, anchorSlot);
        const hasDoors = normalizeBeatPlanDoorStates(game, beatPlan.doorStates).length > 0;
        const allowDoors = checkRollsAllowDoorApply(beatPlan, resolvedRolls);
        if (
            hasDoors &&
            allowDoors &&
            (defer || mergeResult.injected.length > 0) &&
            applyDoorStatesFromBeatPlan(game, beatPlan, presentSlots)
        ) {
            doorsAppliedAtMovement = true;
        }
    }

    const movementResolution = oocOnlyBeat
        ? ({ resolution: { status: 'none' as const }, source: 'beatPlan' as const })
        : validateAndResolveMovement(game, beatPlan, presentSlots, userBatch);
    const validatedMovement = movementResolution.resolution;

    if (
        !movementAlreadyApplied &&
        validatedMovement.status === 'accepted' &&
        game.dnd.explorationMap &&
        (hasBlueprintMapUpdateContent(validatedMovement.mapUpdate) ||
            hasMapUpdateContent(validatedMovement.mapUpdate))
    ) {
        if (input.beforeEarlyMovementApply) {
            await input.beforeEarlyMovementApply(validatedMovement);
        }
        applyValidatedPlayerMovement(game, validatedMovement, presentSlots);
        movementAlreadyApplied = true;
    }

    return {
        beatPlan,
        resolvedRolls,
        movementResolution,
        validatedMovement,
        movementAlreadyApplied,
        earlyPcDamageSheetIds,
        doorsAppliedAtMovement
    };
}

export interface StructuredBookkeepingApplyInput {
    game: GameRecord;
    diff: BookkeepingDiff;
    beatPlan: PlayerBeatPlan;
    userBatch?: ChatMessage[];
    presentSlots: number[];
    threadId: string;
    oocOnlyBeat?: boolean;
    narrative?: string;
    playerTurns?: string;
    validatedMovement?: PlayerMovementResolution;
    movementAlreadyApplied?: boolean;
    resolvedRolls?: ResolvedRoll[];
    movementResolution?: MovementResolutionResult;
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
        narrative = '',
        playerTurns = '',
        validatedMovement,
        movementAlreadyApplied,
        resolvedRolls = [],
        partyRegrouped = false,
        hpAtTurnStart = captureHpAtTurnStart(game),
        now = Date.now()
    } = input;

    const scenario = input.scenario ?? getScenarioById(game.dnd.scenarioId);
    const difficulty = resolveDifficulty(game.dnd);
    const anchorSlot = presentSlots[0];

    const { diff: policyDiff, stats: policyStats } = enforceBookkeepingPolicy(
        input.diff,
        game,
        beatPlan,
        {
            oocOnlyBeat,
            userBatch,
            anchorSlot,
            resolvedRolls
        }
    );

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

    const pcDamageMerge = mergePcDamageIntoBookkeepingDiff(
        appliedDiff,
        game,
        beatPlan,
        resolvedRolls,
        { difficulty, hpAtTurnStart }
    );
    appliedDiff = pcDamageMerge.diff;

    appliedDiff = mergeTpkObjectiveIfNeeded(appliedDiff, game, scenario, { difficulty });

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

    const deltaLevelUps: LevelUpChange[] = [];
    for (const delta of appliedDiff.deltas) {
        if (delta.xpAdd === undefined && delta.xp === undefined) continue;
        const sheetKey =
            resolveSheetKey(game.dnd.sheets, delta.sheetId) ?? String(delta.sheetId);
        const sheet = game.dnd.sheets[sheetKey];
        if (!sheet) continue;
        const change = levelUpSheetFromXp(sheet);
        if (change) deltaLevelUps.push(change);
    }
    const allLevelUps = [...levelUps, ...deltaLevelUps];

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

export interface ApplyStructuredServerBeatInput {
    game: GameRecord;
    beatPlan: PlayerBeatPlan;
    bookkeepingDiff: BookkeepingDiff;
    userBatch?: ChatMessage[];
    presentSlots?: number[];
    threadId?: string;
    oocOnlyBeat?: boolean;
    narrative?: string;
    playerTurns?: string;
    hpAtTurnStart?: Record<string, number>;
    rng?: () => number;
    scenario?: Scenario;
    beforeEarlyMovementApply?: StructuredMovementApplyInput['beforeEarlyMovementApply'];
}

export interface ApplyStructuredServerBeatResult {
    beat: StructuredBeatPlanApplyResult;
    movement: StructuredMovementApplyResult;
    bookkeeping: StructuredBookkeepingApplyResult;
}

/** Full deterministic server apply chain (no LLM). For integration tests and worker orchestration. */
export async function applyStructuredServerBeat(
    input: ApplyStructuredServerBeatInput
): Promise<ApplyStructuredServerBeatResult> {
    const presentSlots =
        input.presentSlots ??
        Object.keys(input.game.dnd.sheets)
            .map((k) => parseInt(k, 10))
            .filter((n) => !Number.isNaN(n));
    const threadId = input.threadId ?? 'main';

    const beat = applyStructuredBeatPlanPhase({
        game: input.game,
        beatPlan: input.beatPlan,
        userBatch: input.userBatch,
        presentSlots,
        oocOnlyBeat: input.oocOnlyBeat,
        scenario: input.scenario
    });

    if (beat.partyResult.followUpTurns.length > 0) {
        throw new Error(
            'applyStructuredServerBeat does not handle party split follow-up turns; run beats per thread'
        );
    }

    const movement = await applyStructuredMovementPhase({
        game: input.game,
        beatPlan: beat.beatPlan,
        userBatch: input.userBatch,
        presentSlots,
        oocOnlyBeat: input.oocOnlyBeat,
        hpAtTurnStart: input.hpAtTurnStart,
        rng: input.rng,
        beforeEarlyMovementApply: input.beforeEarlyMovementApply
    });

    const bookkeeping = await applyStructuredBookkeepingPhase({
        game: input.game,
        diff: input.bookkeepingDiff,
        beatPlan: movement.beatPlan,
        userBatch: input.userBatch,
        presentSlots,
        threadId,
        oocOnlyBeat: input.oocOnlyBeat,
        narrative: input.narrative,
        playerTurns: input.playerTurns,
        validatedMovement: movement.validatedMovement,
        movementAlreadyApplied: movement.movementAlreadyApplied,
        resolvedRolls: movement.resolvedRolls,
        movementResolution: movement.movementResolution,
        partyRegrouped: beat.partyResult.regrouped,
        hpAtTurnStart: input.hpAtTurnStart,
        scenario: input.scenario
    });

    return { beat, movement, bookkeeping };
}
