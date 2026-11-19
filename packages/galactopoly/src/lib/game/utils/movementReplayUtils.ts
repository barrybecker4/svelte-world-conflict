/**
 * Movement Replay Utilities
 * Shared utilities for creating and managing movement replays
 */
import type { MovementReplay, GalactopolyGameStateData } from '#lib/game/entities/gameTypes.js';
import type { DiceRoll } from '#lib/game/mechanics/DiceRoller.js';

export type { DiceRoll };

/** Dice faces/total for replays; isDoubles is unused when building movement animations. */
type ReplayDice = Pick<DiceRoll, 'die1' | 'die2' | 'total'>;

export function createMovementReplay(
    gameId: string,
    playerSlot: number,
    fromPosition: number,
    toPosition: number,
    spaces: number,
    isDiagonal: boolean,
    diceRoll?: ReplayDice
): MovementReplay {
    const replay: MovementReplay = {
        id: `movement-${gameId}-${Date.now()}-${playerSlot}`,
        playerSlotIndex: playerSlot,
        fromPosition,
        toPosition,
        spaces,
        isDiagonal,
        timestamp: Date.now()
    };

    if (diceRoll) {
        replay.diceRoll = {
            die1: diceRoll.die1,
            die2: diceRoll.die2,
            total: diceRoll.total
        };
    }

    return replay;
}

export function createGoToPrisonReplays(
    gameId: string,
    playerSlot: number,
    fromPosition: number,
    goToPrisonPosition: number,
    diceRoll: ReplayDice
): MovementReplay[] {
    const baseTimestamp = Date.now();

    const stepwiseReplay: MovementReplay = {
        id: `movement-${gameId}-${baseTimestamp}-${playerSlot}-stepwise`,
        playerSlotIndex: playerSlot,
        fromPosition,
        toPosition: goToPrisonPosition,
        spaces: diceRoll.total,
        diceRoll: {
            die1: diceRoll.die1,
            die2: diceRoll.die2,
            total: diceRoll.total
        },
        isDiagonal: false,
        timestamp: baseTimestamp
    };

    const diagonalReplay: MovementReplay = {
        id: `movement-${gameId}-${baseTimestamp + 1}-${playerSlot}-diagonal`,
        playerSlotIndex: playerSlot,
        fromPosition: goToPrisonPosition,
        toPosition: 0,
        spaces: 0,
        isDiagonal: true,
        timestamp: baseTimestamp + 1
    };

    return [stepwiseReplay, diagonalReplay];
}

export function addReplayToState(gameState: { state: GalactopolyGameStateData }, replays: MovementReplay[]): void {
    if (!gameState.state.recentMovementReplays) {
        gameState.state.recentMovementReplays = [];
    }

    for (const replay of replays) {
        gameState.state.recentMovementReplays.push(replay);
    }

    const list = gameState.state.recentMovementReplays;
    if (list.length > 10) {
        list.splice(0, list.length - 10);
    }
}
