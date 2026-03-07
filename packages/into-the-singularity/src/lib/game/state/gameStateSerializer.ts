/**
 * Serialize game state for transmission/storage
 * Converts Maps and Dates to JSON-serializable formats
 */

import type { GameState, GameStateData, PlayerId } from '$lib/game/types';
import { mapToObject } from '$lib/game/utils/serializationUtils';
import { getPublicCompaniesInfo } from '../company/playerVisibility.js';
import {
    BROADCAST_EVENT_LOG_ENTRIES,
    BROADCAST_MACRO_HISTORY_RECENT_ENTRIES
} from '$lib/game/constants/gameConstants';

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
        policyDecisions: macro.policyDecisions ? mapToObject(macro.policyDecisions) : {},
        pendingPolicyQuestions: (macro.pendingPolicyQuestions || []).map(pq => ({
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
    const eventLog = (gameState.eventLog ?? []).map(e => ({
        ...e,
        timestamp: e.timestamp instanceof Date ? e.timestamp.toISOString() : (e.timestamp as string)
    }));
    return {
        ...stateWithoutEvents,
        macro,
        companies: mapToObject(gameState.companies),
        publicCompanies: mapToObject(getPublicCompaniesInfo(gameState.companies)),
        proposals: mapToObject(gameState.proposals || new Map()),
        currentDate:
            gameState.currentDate instanceof Date ? gameState.currentDate.toISOString() : gameState.currentDate,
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
        })),
        eventLog
    };
}

/**
 * Strip fields from the serialized macro state that are only needed server-side
 * (simulation tracking arrays, lag expectations, wealth accumulators, etc.).
 * Clients never read these, so omitting them reduces broadcast payload size.
 */
function stripServerOnlyMacroFields(macro: GameStateData['macro']): GameStateData['macro'] {
    const {
        // Periodic update timestamps
        lastGdpUpdate: _lastGdpUpdate,
        lastInflationUpdate: _lastInflationUpdate,
        lastUnemploymentUpdate: _lastUnemploymentUpdate,
        lastInterestRateUpdate: _lastInterestRateUpdate,
        lastBtcSupplyDecay: _lastBtcSupplyDecay,
        // History arrays
        interestRateHistory: _interestRateHistory,
        unemploymentHistory: _unemploymentHistory,
        stockIndexHistory: _stockIndexHistory,
        // Lag/expectation scalars
        effectiveInterestRate: _effectiveInterestRate,
        marketStress: _marketStress,
        expectedInflation: _expectedInflation,
        expectedInterestRate: _expectedInterestRate,
        previousUnemploymentRate: _previousUnemploymentRate,
        // Wealth tracking
        aggregateWealth: _aggregateWealth,
        previousAggregateWealth: _previousAggregateWealth,
        wealthChangeRate: _wealthChangeRate,
        // Volatility internals
        goldVolatilityClusterRemaining: _goldVolatilityClusterRemaining,
        bitcoinVolatilityClusterRemaining: _bitcoinVolatilityClusterRemaining,
        bubbleRiskIndex: _bubbleRiskIndex,
        postBurstRecoveryDays: _postBurstRecoveryDays,
        // Derived field (recomputed each tick server-side)
        companyBtcHoldings: _companyBtcHoldings,
        btcUtilizationSmoothedForMeanReversion: _btcUtilizationSmoothedForMeanReversion,
        ...clientMacro
    } = macro;
    return clientMacro as GameStateData['macro'];
}

/**
 * Serialize game state for WebSocket broadcast.
 * Event log and macro history are trimmed to limit payload size and avoid worker OOM.
 * Server-only macro fields are stripped to reduce payload size.
 */
/**
 * Serialize game state for WebSocket broadcast.
 * macroHistory trimmed to recent entries only; full chart data fetched on-demand via macro-history API.
 */
export function serializeGameStateForBroadcast(gameState: GameState, humanPlayerIds?: Set<PlayerId>): GameStateData {
    const full = serializeGameState(gameState, humanPlayerIds);
    const eventLog = full.eventLog.slice(-BROADCAST_EVENT_LOG_ENTRIES);
    const macroHistory =
        full.macroHistory.length > BROADCAST_MACRO_HISTORY_RECENT_ENTRIES
            ? full.macroHistory.slice(-BROADCAST_MACRO_HISTORY_RECENT_ENTRIES)
            : full.macroHistory;
    const macro = stripServerOnlyMacroFields(full.macro);
    return { ...full, macro, eventLog, macroHistory };
}
