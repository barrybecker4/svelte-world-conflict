/**
 * Serialize game state for transmission/storage. Converts Maps and Dates to JSON-serializable formats.
 */

import type { GameState, GameStateData, PlayerId, Company } from '#lib/game/types.js';
import { getActiveHumanPlayerIds, hasUnvotedPendingPolicy } from '#lib/game/policy/policyQueue.js';
import { mapToObject } from '#lib/game/utils/serializationUtils.js';
import { getPublicCompaniesInfo } from '../company/playerVisibility.js';
import { BROADCAST_EVENT_LOG_ENTRIES, BROADCAST_MACRO_HISTORY_RECENT_ENTRIES } from '#lib/game/constants/gameConstants.js';
import { snapshotTechMilestoneCatalogForSave } from '#lib/game/techTree/techMilestoneCatalogSync.js';
import type { TechMilestone } from '#lib/game/techTree/techTreeMilestonesTypes.js';

function serializePolicyState(macro: GameState['macro']): GameStateData['macro'] {
    if (!macro) return macro as GameStateData['macro'];
    const serialized = {
        ...macro,
        policyDecisions: macro.policyDecisions ? mapToObject(macro.policyDecisions) : {},
        policyOutcomeLedger: macro.policyOutcomeLedger ? mapToObject(macro.policyOutcomeLedger) : {},
        resolvedPolicyQuestionIds: macro.resolvedPolicyQuestionIds ? Array.from(macro.resolvedPolicyQuestionIds) : [],
        pendingPolicyQuestions: (macro.pendingPolicyQuestions || []).map(pq => ({
            ...pq,
            votes: pq.votes ? mapToObject(pq.votes) : {}
        })),
        bootVotes: macro.bootVotes ? Array.from(macro.bootVotes) : []
    };
    return serialized as unknown as GameStateData['macro'];
}

function serializeEventLog(eventLog: GameState['eventLog']) {
    const list = eventLog ?? [];
    return list.map(e => ({
        ...e,
        timestamp: e.timestamp instanceof Date ? e.timestamp.toISOString() : (e.timestamp as string)
    }));
}

function serializeMacroHistory(macroHistory: GameState['macroHistory']) {
    const list = macroHistory || [];
    return list.map(entry => ({
        date: entry.date instanceof Date ? entry.date.toISOString() : entry.date,
        indicators: entry.indicators
    }));
}

function serializeCompanies(companies: GameState['companies']): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    for (const [id, company] of companies) {
        result[id] = {
            ...company,
            portfolio: company.portfolio
                ? {
                      ...company.portfolio,
                      player_companies:
                          company.portfolio.player_companies instanceof Map
                              ? mapToObject(company.portfolio.player_companies)
                              : (company.portfolio.player_companies ?? {})
                  }
                : company.portfolio
        };
    }
    return result;
}

function serializeTimeControl(timeControl: GameState['timeControl'], humanPlayerIds?: Set<PlayerId>) {
    const votesMap = timeControl.playerVotes || new Map();
    return {
        baseRate: timeControl.baseRate,
        playerVotes: mapToObject(votesMap),
        actualRate: timeControl.calculateActualRate(humanPlayerIds)
    };
}

export function serializeGameState(gameState: GameState, humanPlayerIds?: Set<PlayerId>): GameStateData {
    const { events, ...stateWithoutEvents } = gameState;
    const macroBase = serializePolicyState(gameState.macro);
    const policyPauseForHumanVotes =
        humanPlayerIds && humanPlayerIds.size > 0
            ? hasUnvotedPendingPolicy(gameState.macro, getActiveHumanPlayerIds(gameState, humanPlayerIds))
            : false;
    const macro = { ...macroBase, policyPauseForHumanVotes };
    const eventLog = serializeEventLog(gameState.eventLog);
    const macroHistory = serializeMacroHistory(gameState.macroHistory);
    const timeControl = serializeTimeControl(gameState.timeControl, humanPlayerIds);
    const currentDate =
        gameState.currentDate instanceof Date ? gameState.currentDate.toISOString() : gameState.currentDate;

    const techMilestones: TechMilestone[] =
        gameState.techMilestones?.length > 0
            ? structuredClone(gameState.techMilestones)
            : snapshotTechMilestoneCatalogForSave();

    return {
        ...stateWithoutEvents,
        macro,
        companies: serializeCompanies(gameState.companies) as unknown as Record<string, Company>,
        publicCompanies: mapToObject(getPublicCompaniesInfo(gameState.companies)),
        proposals: mapToObject(gameState.proposals || new Map()),
        currentDate,
        timeControl,
        macroHistory,
        eventLog,
        techMilestones
    };
}

const SERVER_ONLY_MACRO_KEYS = [
    'lastGdpUpdate',
    'lastInflationUpdate',
    'lastUnemploymentUpdate',
    'lastInterestRateUpdate',
    'lastBtcSupplyDecay',
    'interestRateHistory',
    'previousInterestRateForMarketPricing',
    'unemploymentHistory',
    'stockIndexHistory',
    'effectiveInterestRate',
    'marketStress',
    'expectedInflation',
    'expectedInterestRate',
    'previousUnemploymentRate',
    'aggregateWealth',
    'previousAggregateWealth',
    'wealthChangeRate',
    'goldVolatilityClusterRemaining',
    'bitcoinVolatilityClusterRemaining',
    'bubbleRiskIndex',
    'postBurstRecoveryDays',
    'companyBtcHoldings',
    'btcSupplyScarcityDenom',
    'btcUtilizationSmoothedForMeanReversion'
];

function stripServerOnlyMacroFields(macro: GameStateData['macro']): GameStateData['macro'] {
    if (!macro) return macro;
    const result = { ...macro };
    for (const key of SERVER_ONLY_MACRO_KEYS) {
        delete (result as Record<string, unknown>)[key];
    }
    return result as GameStateData['macro'];
}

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
