/**
 * Serialize game state for transmission/storage
 * Converts Maps and Dates to JSON-serializable formats
 */

import type { GameState, GameStateData, PlayerId } from './types';
import { mapToObject } from './utils/serializationUtils';
import { getPublicCompaniesInfo } from './playerVisibility';
import { logger } from 'multiplayer-framework/shared';
import { BROADCAST_MACRO_HISTORY_ENTRIES, BROADCAST_EVENT_LOG_ENTRIES } from './constants/gameConstants';

/**
 * Serialize game state for transmission
 * Converts Maps and Dates to JSON-serializable formats
 * Excludes static data like BLACK_SWAN_EVENTS catalog (only needed server-side)
 * @param humanPlayerIds Optional set of human player IDs to use when calculating actualRate
 */
/** Serialized form of macro (policy Maps converted to Records for JSON) */
function serializePolicyState(macro: GameState['macro']): GameStateData['macro'] {
    if (!macro) return macro as GameStateData['macro'];
    const serialized = {
        ...macro,
        policyDecisions: macro.policyDecisions
            ? mapToObject(macro.policyDecisions)
            : {},
        pendingPolicyQuestions: (macro.pendingPolicyQuestions || []).map((pq) => ({
            ...pq,
            votes: pq.votes ? mapToObject(pq.votes) : {}
        })),
        bootVotes: macro.bootVotes ? Array.from(macro.bootVotes) : []
    };
    return serialized as unknown as GameStateData['macro'];
}

export function serializeGameState(gameState: GameState, humanPlayerIds?: Set<PlayerId>): GameStateData {
    const { events, ...stateWithoutEvents } = gameState;
    const macro = serializePolicyState(gameState.macro);
    return {
        ...stateWithoutEvents,
        macro,
        companies: mapToObject(gameState.companies),
        publicCompanies: mapToObject(getPublicCompaniesInfo(gameState.companies)),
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
                //logger.info(`[Serialize] Serializing ${votesMap.size} player votes from Map: ${JSON.stringify(Array.from(votesMap.entries()))}, as object: ${JSON.stringify(votes)}`);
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

/**
 * Serialize game state for WebSocket broadcast with trimmed history.
 * Keeps worker heap under the ~128MB limit; clients get full state from GET /state on load.
 */
export function serializeGameStateForBroadcast(gameState: GameState, humanPlayerIds?: Set<PlayerId>): GameStateData {
    const full = serializeGameState(gameState, humanPlayerIds);
    const macroHistory = full.macroHistory.slice(-BROADCAST_MACRO_HISTORY_ENTRIES);
    const eventLog = full.eventLog.slice(-BROADCAST_EVENT_LOG_ENTRIES);
    return { ...full, macroHistory, eventLog };
}
