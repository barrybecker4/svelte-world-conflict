/**
 * Deserialize game state from JSON format back to proper Map structures
 * Shared utility for both client and server
 */

import type { GameState } from '$lib/game/types';
import { TimeControlImpl } from './TimeControl';

/**
 * Deserialize game state from JSON (converts objects back to Maps)
 */
export function deserializeGameState(data: any): GameState {
    // If it's already a GameState with Maps, return as-is
    if (data.companies instanceof Map) {
        return data as GameState;
    }

    // Otherwise, deserialize from JSON format
    const serialized = data;

    // Deserialize companies Map
    let companies: Map<string, any>;
    if (serialized.companies instanceof Map) {
        companies = serialized.companies;
    } else if (typeof serialized.companies === 'object' && serialized.companies !== null) {
        companies = new Map(Object.entries(serialized.companies));
    } else {
        companies = new Map();
    }

    // Deserialize proposals Map
    let proposals: Map<string, any>;
    if (serialized.proposals instanceof Map) {
        proposals = serialized.proposals;
    } else if (typeof serialized.proposals === 'object' && serialized.proposals !== null) {
        proposals = new Map(Object.entries(serialized.proposals));
    } else {
        proposals = new Map();
    }

    // Deserialize currentDate
    let currentDate: Date;
    if (serialized.currentDate instanceof Date) {
        currentDate = serialized.currentDate;
    } else if (typeof serialized.currentDate === 'string') {
        currentDate = new Date(serialized.currentDate);
    } else {
        currentDate = new Date();
    }

    // Deserialize timeControl
    let timeControl: TimeControlImpl;
    if (serialized.timeControl instanceof TimeControlImpl) {
        timeControl = serialized.timeControl;
    } else {
        const baseRate = serialized.timeControl?.baseRate || 5;
        timeControl = new TimeControlImpl(baseRate);

        if (serialized.timeControl?.playerVotes) {
            if (serialized.timeControl.playerVotes instanceof Map) {
                for (const [playerId, rate] of serialized.timeControl.playerVotes) {
                    timeControl.setPlayerVote(playerId, rate as number);
                }
            } else if (typeof serialized.timeControl.playerVotes === 'object') {
                for (const [playerId, rate] of Object.entries(serialized.timeControl.playerVotes)) {
                    timeControl.setPlayerVote(playerId, rate as number);
                }
            }
        }
    }

    // Deserialize company techState milestoneProgress Maps
    for (const company of companies.values()) {
        if (company.techState?.milestoneProgress) {
            if (!(company.techState.milestoneProgress instanceof Map)) {
                if (typeof company.techState.milestoneProgress === 'object' && company.techState.milestoneProgress !== null) {
                    company.techState.milestoneProgress = new Map(Object.entries(company.techState.milestoneProgress));
                } else {
                    company.techState.milestoneProgress = new Map();
                }
            }
        }
        if (company.techState?.firstMoverBonuses) {
            if (!(company.techState.firstMoverBonuses instanceof Map)) {
                if (typeof company.techState.firstMoverBonuses === 'object' && company.techState.firstMoverBonuses !== null) {
                    company.techState.firstMoverBonuses = new Map(Object.entries(company.techState.firstMoverBonuses));
                } else {
                    company.techState.firstMoverBonuses = new Map();
                }
            }
        }
        if (company.portfolio?.player_companies) {
            if (!(company.portfolio.player_companies instanceof Map)) {
                if (typeof company.portfolio.player_companies === 'object' && company.portfolio.player_companies !== null) {
                    company.portfolio.player_companies = new Map(Object.entries(company.portfolio.player_companies));
                } else {
                    company.portfolio.player_companies = new Map();
                }
            }
        }
    }

    // Deserialize eventLog dates
    let eventLog = serialized.eventLog || [];
    if (Array.isArray(eventLog)) {
        eventLog = eventLog.map((event: any) => ({
            ...event,
            timestamp: event.timestamp instanceof Date ? event.timestamp : new Date(event.timestamp)
        }));
    }

    // Deserialize macro.activeEvents and pendingCascades dates
    let macro = serialized.macro;
    if (macro) {
        macro = { ...macro };
        
        // Deserialize activeEvents dates
        if (Array.isArray(macro.activeEvents)) {
            macro.activeEvents = macro.activeEvents.map((event: any) => ({
                ...event,
                startDate: event.startDate instanceof Date ? event.startDate : new Date(event.startDate),
                endDate: event.endDate ? (event.endDate instanceof Date ? event.endDate : new Date(event.endDate)) : null
            }));
        }
        
        // Deserialize pendingCascades dates
        if (Array.isArray(macro.pendingCascades)) {
            macro.pendingCascades = macro.pendingCascades.map((cascade: any) => ({
                ...cascade,
                triggerDate: cascade.triggerDate instanceof Date ? cascade.triggerDate : new Date(cascade.triggerDate)
            }));
        }
        
        // Deserialize periodic update tracking dates
        if (macro.lastGdpUpdate) {
            macro.lastGdpUpdate = macro.lastGdpUpdate instanceof Date ? macro.lastGdpUpdate : new Date(macro.lastGdpUpdate);
        }
        if (macro.lastInflationUpdate) {
            macro.lastInflationUpdate = macro.lastInflationUpdate instanceof Date ? macro.lastInflationUpdate : new Date(macro.lastInflationUpdate);
        }
        if (macro.lastUnemploymentUpdate) {
            macro.lastUnemploymentUpdate = macro.lastUnemploymentUpdate instanceof Date ? macro.lastUnemploymentUpdate : new Date(macro.lastUnemploymentUpdate);
        }
        if (macro.lastInterestRateUpdate) {
            macro.lastInterestRateUpdate = macro.lastInterestRateUpdate instanceof Date ? macro.lastInterestRateUpdate : new Date(macro.lastInterestRateUpdate);
        }
        if (macro.lastBitcoinAdoptionUpdate) {
            macro.lastBitcoinAdoptionUpdate = macro.lastBitcoinAdoptionUpdate instanceof Date ? macro.lastBitcoinAdoptionUpdate : new Date(macro.lastBitcoinAdoptionUpdate);
        }
    }

    // Deserialize macroHistory dates
    let macroHistory = serialized.macroHistory || [];
    if (Array.isArray(macroHistory)) {
        macroHistory = macroHistory.map((entry: any) => ({
            date: entry.date instanceof Date ? entry.date : new Date(entry.date),
            indicators: entry.indicators
        }));
    }

    return {
        ...serialized,
        companies,
        proposals,
        currentDate,
        timeControl,
        eventLog: eventLog || [],
        macro: macro || serialized.macro,
        macroHistory: macroHistory || []
    } as GameState;
}
