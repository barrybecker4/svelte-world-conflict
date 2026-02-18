/**
 * Serialize game state for transmission/storage
 * Converts Maps and Dates to JSON-serializable formats
 */

import type { GameState, GameStateData, PlayerId } from './types';
import { mapToObject } from './utils/serializationUtils';
import { getPublicCompaniesInfo } from './playerVisibility';
import { BROADCAST_EVENT_LOG_ENTRIES } from './constants/gameConstants';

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
                return mapToObject(votesMap);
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
 * Serialize game state for WebSocket broadcast.
 * Event log is trimmed to limit payload size. Macro history is sent in full so the
 * "Last 5 Years" chart does not flicker when alternating between tick (full) and
 * WebSocket (previously trimmed) updates. With weekly recording, 5 years ≈ 260 entries.
 */
export function serializeGameStateForBroadcast(gameState: GameState, humanPlayerIds?: Set<PlayerId>): GameStateData {
    const full = serializeGameState(gameState, humanPlayerIds);
    const eventLog = full.eventLog.slice(-BROADCAST_EVENT_LOG_ENTRIES);
    return { ...full, eventLog };
}
