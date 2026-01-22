/**
 * Deserialize game state from JSON format back to proper Map structures
 * Shared utility for both client and server
 */

import type { GameState, GameEvent, ActiveEvent, PendingCascade, MacroHistoryEntry, Company, Proposal, BlackSwanEvent } from '$lib/game/types';
import { TimeControlImpl } from './TimeControl';
import { objectToMap, deserializeDate } from './utils/serializationUtils';
import { CompanyDeserializer } from './utils/CompanyDeserializer';
import { logger } from 'multiplayer-framework/shared';

/**
 * Serialized game state format (from JSON)
 */
interface SerializedGameState {
    companies?: Record<string, Company> | Map<string, Company>;
    proposals?: Record<string, Proposal> | Map<string, Proposal>;
    currentDate?: Date | string;
    timeControl?: {
        baseRate?: number;
        playerVotes?: Record<string, number> | Map<string, number>;
    };
    eventLog?: Array<{ timestamp: Date | string; [key: string]: unknown }>;
    macro?: {
        activeEvents?: Array<{ startDate: Date | string; endDate?: Date | string | null; [key: string]: unknown }>;
        pendingCascades?: Array<{ triggerDate: Date | string; [key: string]: unknown }>;
        lastGdpUpdate?: Date | string;
        lastInflationUpdate?: Date | string;
        lastUnemploymentUpdate?: Date | string;
        lastInterestRateUpdate?: Date | string;
        lastBitcoinAdoptionUpdate?: Date | string;
        [key: string]: unknown;
    };
    macroHistory?: Array<{ date: Date | string; indicators: unknown }>;
    [key: string]: unknown;
}

/**
 * Deserialize game state from JSON (converts objects back to Maps)
 */
export function deserializeGameState(data: SerializedGameState | GameState): GameState {
    // If it's already a GameState with Maps, return as-is
    if (data.companies instanceof Map) {
        return data as GameState;
    }

    // Otherwise, deserialize from JSON format
    const serialized = data;

    // Deserialize companies Map
    const companies = objectToMap<string, Company>(serialized.companies || {});

    // Deserialize proposals Map
    const proposals = objectToMap<string, Proposal>(serialized.proposals || {});

    // Deserialize currentDate
    const currentDate = deserializeDate(serialized.currentDate);

    // Deserialize timeControl
    let timeControl: TimeControlImpl;
    if (serialized.timeControl instanceof TimeControlImpl) {
        timeControl = serialized.timeControl;
    } else {
        const baseRate = serialized.timeControl?.baseRate || 5;
        timeControl = new TimeControlImpl(baseRate);

        if (serialized.timeControl?.playerVotes) {
            // Handle both Map and Record formats
            let playerVotes: Map<string, number>;
            if (serialized.timeControl.playerVotes instanceof Map) {
                playerVotes = serialized.timeControl.playerVotes;
            } else {
                playerVotes = objectToMap<string, number>(serialized.timeControl.playerVotes);
            }
            
            // Log for debugging
            logger.info(`[Deserialize] Restoring ${playerVotes.size} player votes: ${JSON.stringify(Array.from(playerVotes.entries()))}`);
            
            for (const [playerId, rate] of playerVotes) {
                timeControl.setPlayerVote(playerId, rate);
            }
            
            logger.info(`[Deserialize] After restoring, timeControl has ${timeControl.playerVotes.size} votes: ${JSON.stringify(Array.from(timeControl.playerVotes.entries()))}`);
        }
    }

    // Deserialize company Maps
    CompanyDeserializer.deserializeCompanies(companies);

    // Deserialize eventLog dates
    const eventLog: GameEvent[] = (serialized.eventLog || []).map((event) => ({
        ...event,
        timestamp: deserializeDate(event.timestamp)
    } as GameEvent));

    // Deserialize macro.activeEvents and pendingCascades dates
    const macro = serialized.macro ? {
        ...serialized.macro,
        activeEvents: (serialized.macro.activeEvents || []).map((event): ActiveEvent => ({
            ...event,
            startDate: deserializeDate(event.startDate),
            endDate: event.endDate ? deserializeDate(event.endDate) : null
        } as ActiveEvent)),
        pendingCascades: (serialized.macro.pendingCascades || []).map((cascade): PendingCascade => ({
            ...cascade,
            triggerDate: deserializeDate(cascade.triggerDate)
        } as PendingCascade)),
        lastGdpUpdate: serialized.macro.lastGdpUpdate ? deserializeDate(serialized.macro.lastGdpUpdate) : undefined,
        lastInflationUpdate: serialized.macro.lastInflationUpdate ? deserializeDate(serialized.macro.lastInflationUpdate) : undefined,
        lastUnemploymentUpdate: serialized.macro.lastUnemploymentUpdate ? deserializeDate(serialized.macro.lastUnemploymentUpdate) : undefined,
        lastInterestRateUpdate: serialized.macro.lastInterestRateUpdate ? deserializeDate(serialized.macro.lastInterestRateUpdate) : undefined,
        lastBitcoinAdoptionUpdate: serialized.macro.lastBitcoinAdoptionUpdate ? deserializeDate(serialized.macro.lastBitcoinAdoptionUpdate) : undefined,
    } : serialized.macro;

    // Deserialize macroHistory dates
    const macroHistory: MacroHistoryEntry[] = (serialized.macroHistory || []).map((entry): MacroHistoryEntry => ({
        date: deserializeDate(entry.date),
        indicators: entry.indicators as MacroHistoryEntry['indicators']
    }));

    // events field is excluded from transmission (static catalog only needed server-side)
    // Server-side code will restore it from BLACK_SWAN_EVENTS when needed
    // Client doesn't need it at all
    const events: BlackSwanEvent[] = (serialized as any).events || [];

    return {
        ...serialized,
        companies,
        proposals,
        currentDate,
        timeControl,
        events,
        eventLog: eventLog || [],
        macro: macro || serialized.macro,
        macroHistory: macroHistory || []
    } as GameState;
}
