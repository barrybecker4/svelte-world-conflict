import type { GalactopolyGameState } from '#lib/game/state/GalactopolyGameState.js';
import { DiceRoller } from '#lib/game/mechanics/DiceRoller.js';
import { type LandingAction, LandingHandler } from '#lib/game/mechanics/LandingHandler.js';
import { wouldPassHyperwarp } from '#lib/game/constants/movementOrder.js';
import type { MovementReplay } from '#lib/game/entities/gameTypes.js';
import { createGoToPrisonReplays, createMovementReplay, type DiceRoll } from '#lib/game/utils/movementReplayUtils.js';

const PRISON_POSITION = 0;

export interface PlayerMovementResult {
    newPosition: number;
    isDiagonal: boolean;
    goToPrisonPosition: number | null;
    landingAction: LandingAction | null;
    passedHyperwarp: boolean;
}

function prisonLandingAction(gs: GalactopolyGameState, message?: string): LandingAction {
    return {
        type: 'go-to-jail',
        space: gs.getBoardSpaceAtPosition(PRISON_POSITION),
        ...(message ? { message } : {})
    };
}

function resetDoublesAndMarkRolled(gs: GalactopolyGameState): void {
    gs.state.hasRolled = true;
    gs.state.doublesCount = 0;
}

function markSentToPrison(gs: GalactopolyGameState, playerSlot: number): void {
    gs.putPlayerInJail(playerSlot);
    gs.setPlayerPosition(playerSlot, PRISON_POSITION);
}

export function sendToPrisonFromSpace(
    gs: GalactopolyGameState,
    playerSlot: number,
    landedPosition: number
): Omit<PlayerMovementResult, 'passedHyperwarp'> & { goToPrisonPosition: number } {
    markSentToPrison(gs, playerSlot);
    resetDoublesAndMarkRolled(gs);
    return {
        newPosition: PRISON_POSITION,
        isDiagonal: true,
        goToPrisonPosition: landedPosition,
        landingAction: prisonLandingAction(gs)
    };
}

export function sendToPrisonForTripleDoubles(
    gs: GalactopolyGameState,
    playerSlot: number
): Omit<PlayerMovementResult, 'goToPrisonPosition' | 'passedHyperwarp'> {
    markSentToPrison(gs, playerSlot);
    gs.state.doublesCount = 0;
    gs.state.hasRolled = true;
    return {
        newPosition: PRISON_POSITION,
        isDiagonal: true,
        landingAction: prisonLandingAction(gs, 'Doubles rolled 3 times - Go to Prison')
    };
}

export function finishNormalMovement(
    gs: GalactopolyGameState,
    playerSlot: number,
    roll: DiceRoll,
    oldPosition: number,
    newPosition: number
): Pick<PlayerMovementResult, 'newPosition' | 'passedHyperwarp' | 'landingAction'> {
    const passedHyperwarp = wouldPassHyperwarp(oldPosition, roll.total);
    const landingAction = LandingHandler.handleLanding(gs, playerSlot, newPosition, roll.total);
    landingAction.passedHyperwarp = passedHyperwarp;
    if (!roll.isDoubles || gs.state.doublesCount >= 3) {
        gs.state.hasRolled = true;
    }
    return { newPosition, passedHyperwarp, landingAction };
}

function isGoToPrisonSpace(gs: GalactopolyGameState, position: number): boolean {
    return gs.getBoardSpaceAtPosition(position)?.type === 'go-to-prison';
}

export function resolvePlayerMovement(
    gs: GalactopolyGameState,
    playerSlot: number,
    roll: DiceRoll,
    oldPosition: number
): PlayerMovementResult {
    if (DiceRoller.checkTripleDoubles(gs, roll.isDoubles)) {
        return { ...sendToPrisonForTripleDoubles(gs, playerSlot), goToPrisonPosition: null, passedHyperwarp: false };
    }

    const passedHyperwarp = wouldPassHyperwarp(oldPosition, roll.total);
    const newPosition = gs.movePlayer(playerSlot, roll.total);

    if (isGoToPrisonSpace(gs, newPosition)) {
        return { ...sendToPrisonFromSpace(gs, playerSlot, newPosition), passedHyperwarp };
    }

    return {
        ...finishNormalMovement(gs, playerSlot, roll, oldPosition, newPosition),
        isDiagonal: false,
        goToPrisonPosition: null
    };
}

function buildDiagonalReplays(
    gs: GalactopolyGameState,
    playerSlot: number,
    oldPosition: number,
    goToPrisonPosition: number,
    roll: DiceRoll
): MovementReplay[] {
    return createGoToPrisonReplays(gs.gameId, playerSlot, oldPosition, goToPrisonPosition, roll);
}

function buildStandardReplay(
    gs: GalactopolyGameState,
    playerSlot: number,
    oldPosition: number,
    movement: PlayerMovementResult,
    roll: DiceRoll
): MovementReplay[] {
    return [
        createMovementReplay(
            gs.gameId,
            playerSlot,
            oldPosition,
            movement.newPosition,
            movement.isDiagonal ? 0 : roll.total,
            movement.isDiagonal,
            roll
        )
    ];
}

export function buildMovementReplays(
    gs: GalactopolyGameState,
    playerSlot: number,
    oldPosition: number,
    movement: PlayerMovementResult,
    roll: DiceRoll
): MovementReplay[] {
    if (movement.isDiagonal && movement.goToPrisonPosition !== null) {
        return buildDiagonalReplays(gs, playerSlot, oldPosition, movement.goToPrisonPosition, roll);
    }
    return buildStandardReplay(gs, playerSlot, oldPosition, movement, roll);
}

export function jailReleaseMovement(
    gs: GalactopolyGameState,
    playerSlot: number,
    roll: DiceRoll
): {
    landingAction: LandingAction | null;
    movementReplays: MovementReplay[];
    passedHyperwarp: boolean;
} {
    const oldPosition = gs.getPlayerPosition(playerSlot);
    const newPosition = gs.movePlayer(playerSlot, roll.total);

    if (isGoToPrisonSpace(gs, newPosition)) {
        const prison = sendToPrisonFromSpace(gs, playerSlot, newPosition);
        return {
            landingAction: prison.landingAction,
            movementReplays: buildDiagonalReplays(gs, playerSlot, oldPosition, newPosition, roll),
            passedHyperwarp: wouldPassHyperwarp(oldPosition, roll.total)
        };
    }

    const movement = finishNormalMovement(gs, playerSlot, roll, oldPosition, newPosition);
    const movementReplays = [
        createMovementReplay(gs.gameId, playerSlot, oldPosition, newPosition, roll.total, false, roll)
    ];
    return { landingAction: movement.landingAction, movementReplays, passedHyperwarp: movement.passedHyperwarp };
}
