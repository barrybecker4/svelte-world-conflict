import { createRng } from '../../dice/dice';
import type { ResolvedRoll } from '../../dice/resolveRolls';
import type { PlayerMovementResolution } from '../../level/resolvePlayerMovement';
import {
    applyValidatedPlayerMovement,
    hasGameMapUpdateContent
} from '../../map/applyGameMapUpdate';
import { regroupIfAllPartySlotsCoLocated } from '../../party/partyRegroup';
import {
    applyPcDamageFromResolvedRolls,
    captureHpAtTurnStart
} from '../../sheet/combat/pcDamageSync';
import type { ChatMessage, GameRecord } from '../../types';
import {
    resolveRollsFromPlan,
    validateAndResolveMovement,
    type MovementResolutionResult
} from '../apply/applyPlayerBeatPlan';
import { applyBeatPlanDoorsAtMovement } from '../doors/beatPlanDoors';
import type { PlayerBeatPlan } from '../plan/playerBeatPlan';

export interface StructuredMovementApplyInput {
    game: GameRecord;
    beatPlan: PlayerBeatPlan;
    userBatch?: ChatMessage[];
    presentSlots: number[];
    oocOnlyBeat?: boolean;
    oocKnowledgeBeat?: boolean;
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
        oocKnowledgeBeat,
        hpAtTurnStart = captureHpAtTurnStart(game),
        rng = createRng(),
        movementAlreadyApplied: movementAlreadyAppliedInput = false
    } = input;

    const anchorSlot = presentSlots[0];
    let beatPlan = input.beatPlan;
    let movementAlreadyApplied = movementAlreadyAppliedInput;

    const skipMechanicsForOoc = oocOnlyBeat && !oocKnowledgeBeat;

    const resolvedRolls = skipMechanicsForOoc
        ? []
        : resolveRollsFromPlan(beatPlan, { sheets: game.dnd.sheets, rng });

    const earlyPcDamageSheetIds = skipMechanicsForOoc
        ? []
        : applyPcDamageFromResolvedRolls(game, beatPlan, resolvedRolls, hpAtTurnStart);

    let doorsAppliedAtMovement = false;
    if (!skipMechanicsForOoc && anchorSlot != null) {
        const doorResult = applyBeatPlanDoorsAtMovement(
            game,
            beatPlan,
            anchorSlot,
            presentSlots,
            resolvedRolls
        );
        beatPlan = doorResult.beatPlan;
        doorsAppliedAtMovement = doorResult.doorsApplied;
    }

    const movementResolution = skipMechanicsForOoc
        ? ({ resolution: { status: 'none' as const }, source: 'beatPlan' as const })
        : validateAndResolveMovement(game, beatPlan, presentSlots, userBatch);
    const validatedMovement = movementResolution.resolution;

    if (
        !movementAlreadyApplied &&
        validatedMovement.status === 'accepted' &&
        game.dnd.explorationMap &&
        hasGameMapUpdateContent(game, validatedMovement.mapUpdate, 'movement')
    ) {
        if (input.beforeEarlyMovementApply) {
            await input.beforeEarlyMovementApply(validatedMovement);
        }
        applyValidatedPlayerMovement(game, validatedMovement, presentSlots);
        movementAlreadyApplied = true;
        regroupIfAllPartySlotsCoLocated(game, Date.now());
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
