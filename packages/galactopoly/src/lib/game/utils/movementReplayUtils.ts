/**
 * Movement Replay Utilities
 * Shared utilities for creating and managing movement replays
 */
import type { MovementReplay, GalactopolyGameStateData } from '$lib/game/entities/gameTypes';

export interface DiceRoll {
    die1: number;
    die2: number;
    total: number;
    isDoubles?: boolean;
}

export function createMovementReplay(
    gameId: string,
    playerSlot: number,
    fromPosition: number,
    toPosition: number,
    spaces: number,
    isDiagonal: boolean,
    diceRoll?: DiceRoll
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
    diceRoll: DiceRoll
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
