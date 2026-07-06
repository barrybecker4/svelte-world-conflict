import type { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { DiceRoller } from '$lib/game/mechanics/DiceRoller';
import { createPlayerEvent, type PlayerEventPayload } from '$lib/game/utils/playerEventFactory';
import { formatPlayerNameForLog } from '$lib/utils/logMessageUtils';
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

function maybeDoublesEvent(
    player: ReturnType<typeof requirePlayer>,
    playerSlot: number,
    roll: ReturnType<typeof DiceRoller.roll>
): PlayerEventPayload | undefined {
    if (!roll.isDoubles) return undefined;
    return createPlayerEvent(
        playerSlot,
        player.name,
        player.token,
        'roll-doubles',
        `${formatPlayerNameForLog(player.name, playerSlot)} rolls doubles (${roll.die1} and ${roll.die2})`
    );
}

function collectRollEvents(
    player: ReturnType<typeof requirePlayer>,
    playerSlot: number,
    movement: PlayerMovementResult,
    roll: ReturnType<typeof DiceRoller.roll>,
    processedEvent?: PlayerEventPayload
): PlayerEventPayload[] {
    return [
        maybeJailEvent(player, playerSlot, movement),
        processedEvent,
        maybeDoublesEvent(player, playerSlot, roll)
    ].filter((event): event is PlayerEventPayload => event !== undefined);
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

export function applyRoll(gs: GalactopolyGameState, playerSlot: number): ApplyGalactopolyResult {
    requireCurrentTurn(gs, playerSlot);
    validateDiceRoll(gs, playerSlot);

    const roll = DiceRoller.roll(gs);
    gs.state.lastDiceRoll = roll;

    const oldPosition = gs.getPlayerPosition(playerSlot);
    const movement = resolvePlayerMovement(gs, playerSlot, roll, oldPosition);
    const player = requirePlayer(gs, playerSlot);
    const movementReplays = buildMovementReplays(gs, playerSlot, oldPosition, movement, roll);

    addReplayToState(gs, movementReplays);
    const processed = processAutomaticLandingActions(gs, playerSlot, movement.landingAction);
    const playerEvents = collectRollEvents(player, playerSlot, movement, roll, processed?.playerEvent);

    return { presentation: rollPresentation(movement, roll, movementReplays, playerEvents) };
}
