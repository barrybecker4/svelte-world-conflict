/**
 * Serialize game state for transmission/storage
 * Converts Maps and Dates to JSON-serializable formats
 */

import type { GameState, GameStateData, PlayerId } from './types';
import { mapToObject } from './utils/serializationUtils';
import { logger } from 'multiplayer-framework/shared';

/**
 * Serialize game state for transmission
 * Converts Maps and Dates to JSON-serializable formats
 * Excludes static data like BLACK_SWAN_EVENTS catalog (only needed server-side)
 * @param humanPlayerIds Optional set of human player IDs to use when calculating actualRate
 */
export function serializeGameState(gameState: GameState, humanPlayerIds?: Set<PlayerId>): GameStateData {
    const { events, ...stateWithoutEvents } = gameState;
    return {
        ...stateWithoutEvents,
        companies: mapToObject(gameState.companies),
        proposals: mapToObject(gameState.proposals || new Map()),
        currentDate: gameState.currentDate instanceof Date
            ? gameState.currentDate.toISOString()
            : gameState.currentDate,
        timeControl: {
            baseRate: gameState.timeControl.baseRate,
            playerVotes: (() => {
                const votesMap = gameState.timeControl.playerVotes || new Map();
                const votes = mapToObject(votesMap);
                // Log for debugging
                logger.info(`[Serialize] Serializing ${votesMap.size} player votes from Map: ${JSON.stringify(Array.from(votesMap.entries()))}, as object: ${JSON.stringify(votes)}`);
                return votes;
            })(),
            actualRate: gameState.timeControl.calculateActualRate(humanPlayerIds)
        },
        macroHistory: (gameState.macroHistory || []).map(entry => ({
            date: entry.date instanceof Date ? entry.date.toISOString() : entry.date,
            indicators: entry.indicators
        }))
    };
}
