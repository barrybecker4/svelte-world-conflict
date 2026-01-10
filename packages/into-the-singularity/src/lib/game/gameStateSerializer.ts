/**
 * Serialize game state for transmission/storage
 * Converts Maps and Dates to JSON-serializable formats
 */

import type { GameState, GameStateData } from './types';
import { mapToObject } from './utils/serializationUtils';

/**
 * Serialize game state for transmission
 * Converts Maps and Dates to JSON-serializable formats
 */
export function serializeGameState(gameState: GameState): GameStateData {
    return {
        ...gameState,
        companies: mapToObject(gameState.companies),
        proposals: mapToObject(gameState.proposals || new Map()),
        currentDate: gameState.currentDate instanceof Date
            ? gameState.currentDate.toISOString()
            : gameState.currentDate,
        timeControl: {
            baseRate: gameState.timeControl.baseRate,
            playerVotes: mapToObject(gameState.timeControl.playerVotes || new Map()),
            actualRate: gameState.timeControl.calculateActualRate()
        },
        macroHistory: (gameState.macroHistory || []).map(entry => ({
            date: entry.date instanceof Date ? entry.date.toISOString() : entry.date,
            indicators: entry.indicators
        }))
    };
}
