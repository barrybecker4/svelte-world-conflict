import type { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { DiceRoller, type DiceRoll } from '$lib/game/mechanics/DiceRoller';
import { GALACTOPOLY_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { PlayerEventPayload } from '$lib/game/utils/playerEventFactory';
import { collectMovementLogEvents } from '$lib/game/utils/movementLogEvents';
import { addReplayToState } from '$lib/game/utils/movementReplayUtils';
import { processAutomaticLandingActions } from '$lib/game/utils/landingProcessing';
import type { ApplyGalactopolyResult } from '../types';
import { createJailSentEvent, requireCurrentTurn, requirePlayer } from './helpers';
import { buildMovementReplays, resolvePlayerMovement, type PlayerMovementResult } from './movement';

function validateDiceRoll(gs: GalactopolyGameState, playerSlot: number): void {
    const canRollAgain = gs.state.lastDiceRoll?.isDoubles && gs.state.doublesCount > 0 && gs.state.doublesCount < 3;
    if (gs.state.hasRolled && !canRollAgain) {
        throw new Error('Already rolled this turn');
    }
    if (gs.isPlayerInJail(playerSlot)) {
        throw new Error('Player is in jail. Use jail action endpoint.');
    }
}

function jailReasonForRoll(movement: PlayerMovementResult): string {
    return movement.goToPrisonPosition !== null ? ' (landed on Go to Interstellar Prison)' : ' (rolled three doubles)';
}

function maybeJailEvent(
    player: ReturnType<typeof requirePlayer>,
    playerSlot: number,
    movement: PlayerMovementResult
): PlayerEventPayload | undefined {
    if (movement.landingAction?.type !== 'go-to-jail') return undefined;
    return createJailSentEvent(player, playerSlot, jailReasonForRoll(movement));
}

function collectRollEvents(
    gs: GalactopolyGameState,
    player: ReturnType<typeof requirePlayer>,
    playerSlot: number,
    movement: PlayerMovementResult,
    roll: ReturnType<typeof DiceRoller.roll>,
    processedEvent?: PlayerEventPayload
): PlayerEventPayload[] {
    const events = collectMovementLogEvents(gs, player, playerSlot, roll, {
        newPosition: movement.newPosition,
        passedHyperwarp: movement.passedHyperwarp,
        landingAction: movement.landingAction
    });

    const jailEvent = maybeJailEvent(player, playerSlot, movement);
    if (jailEvent) events.push(jailEvent);
    if (processedEvent) events.push(processedEvent);

    return events;
}

function rollPresentation(
    movement: PlayerMovementResult,
    roll: ReturnType<typeof DiceRoller.roll>,
    movementReplays: ReturnType<typeof buildMovementReplays>,
    playerEvents: PlayerEventPayload[]
): ApplyGalactopolyResult['presentation'] {
    return {
        movementReplays,
        playerEvents: playerEvents.length > 0 ? playerEvents : undefined,
        landingAction: movement.landingAction,
        rollResult: {
            die1: roll.die1,
            die2: roll.die2,
            total: roll.total,
            isDoubles: roll.isDoubles ?? false
        },
        passedHyperwarp: movement.passedHyperwarp
    };
}

function resolveRoll(gs: GalactopolyGameState, authoritativeRoll?: DiceRoll): DiceRoll {
    if (authoritativeRoll) {
        gs.rng.nextInt(1, GALACTOPOLY_CONSTANTS.DICE_SIDES);
        gs.rng.nextInt(1, GALACTOPOLY_CONSTANTS.DICE_SIDES);
        return {
            die1: authoritativeRoll.die1,
            die2: authoritativeRoll.die2,
            total: authoritativeRoll.total,
            isDoubles: authoritativeRoll.isDoubles ?? authoritativeRoll.die1 === authoritativeRoll.die2
        };
    }
    return DiceRoller.roll(gs);
}

export function applyRoll(
    gs: GalactopolyGameState,
    playerSlot: number,
    authoritativeRoll?: DiceRoll
): ApplyGalactopolyResult {
    requireCurrentTurn(gs, playerSlot);
    validateDiceRoll(gs, playerSlot);

    const roll = resolveRoll(gs, authoritativeRoll);
    gs.state.lastDiceRoll = roll;

    const oldPosition = gs.getPlayerPosition(playerSlot);
    const movement = resolvePlayerMovement(gs, playerSlot, roll, oldPosition);
    const player = requirePlayer(gs, playerSlot);
    const movementReplays = buildMovementReplays(gs, playerSlot, oldPosition, movement, roll);

    addReplayToState(gs, movementReplays);
    const processed = processAutomaticLandingActions(gs, playerSlot, movement.landingAction);
    const playerEvents = collectRollEvents(gs, player, playerSlot, movement, roll, processed?.playerEvent);

    return { presentation: rollPresentation(movement, roll, movementReplays, playerEvents) };
}
