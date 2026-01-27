/**
 * Movement Replay Utilities
 * Shared utilities for creating and managing movement replays
 */
import type { MovementReplay, GalactopolyGameStateData } from '$lib/game/entities/gameTypes';

export interface DiceRoll {
    die1: number;
    die2: number;
    total: number;
}

/**
 * Creates a standard movement replay
 */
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

/**
 * Creates movement replays for "go to prison" scenarios
 * Returns two replays: stepwise to "go to prison" space, then diagonal to prison
 */
export function createGoToPrisonReplays(
    gameId: string,
    playerSlot: number,
    fromPosition: number,
    goToPrisonPosition: number,
    diceRoll: DiceRoll
): MovementReplay[] {
    const baseTimestamp = Date.now();

    // First replay: Stepwise movement to "go to prison" space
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

    // Second replay: Diagonal movement from "go to prison" to prison
    const diagonalReplay: MovementReplay = {
        id: `movement-${gameId}-${baseTimestamp + 1}-${playerSlot}-diagonal`,
        playerSlotIndex: playerSlot,
        fromPosition: goToPrisonPosition,
        toPosition: 0, // Prison
        spaces: 0,
        isDiagonal: true,
        timestamp: baseTimestamp + 1 // Slightly later timestamp to ensure proper ordering
    };

    return [stepwiseReplay, diagonalReplay];
}

/**
 * Adds movement replays to game state (with 10-item limit)
 */
export function addReplayToState(
    gameState: { state: GalactopolyGameStateData },
    replays: MovementReplay[]
): void {
    if (!gameState.state.recentMovementReplays) {
        gameState.state.recentMovementReplays = [];
    }

    for (const replay of replays) {
        gameState.state.recentMovementReplays.push(replay);
    }

    // Keep only last 10 replays
    const list = gameState.state.recentMovementReplays;
    if (list.length > 10) {
        list.splice(0, list.length - 10);
    }
}
