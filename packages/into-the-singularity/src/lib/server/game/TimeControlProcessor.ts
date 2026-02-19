/**
 * Utility for processing time control calculations
 * Eliminates duplication between GameRoom and GameLoopService
 */

import type { GameState, PlayerRecord, PlayerId } from '$lib/game/types';

export interface TimeControlResult {
    daysThisTick: number;
    humanPlayerIds: Set<PlayerId> | undefined;
}

/**
 * Process time control for a game tick
 * Returns the number of days to process and human player IDs
 */
export function processTimeControl(
    gameState: GameState,
    elapsedSeconds: number,
    players: PlayerRecord[]
): TimeControlResult {
    const humanPlayerIds = new Set(
        players.filter(p => !p.isAI).map(p => p.playerId)
    );

    const daysThisTick = gameState.timeControl.getDaysToProcess(elapsedSeconds, humanPlayerIds);

    return {
        daysThisTick,
        humanPlayerIds: humanPlayerIds.size > 0 ? humanPlayerIds : undefined
    };
}
