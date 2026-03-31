/**
 * Deserialize game state from JSON format back to proper Map structures.
 * Shared utility for both client and server.
 *
 * Required (throws if missing or invalid): currentDate, timeControl with baseRate, each company's
 * industry (via CompanyDeserializer), sharesOutstanding > 0.
 * Optional / backward-compat (defaulted if absent): companies, proposals (empty Map), macro,
 * eventLog, macroHistory, events.
 */

import type {
    GameState,
    GameStateData,
    GameEvent,
    MacroHistoryEntry,
    Company,
    Proposal,
    BlackSwanEvent
} from '$lib/game/types';
import { TimeControlImpl } from '$lib/game/time/TimeControl';
import { objectToMap, deserializeDate } from '$lib/game/utils/serializationUtils';
import { CompanyDeserializer } from '$lib/game/utils/CompanyDeserializer';
import { deserializeMacroState } from '$lib/game/state/gameStateDeserializerMacro';
import { normalizeGameConfiguration } from '$lib/game/state/normalizeGameConfiguration';
import type { GameConfiguration } from '$lib/game/types';
import { EXTERNAL_BTC_HOLDING_FRACTION, BTC_AVAILABLE_SUPPLY } from '$lib/game/constants/gameConstants';

/**
 * Under Bitcoin standard, portfolio.bitcoin must be in BTC and total held cannot exceed allocable supply.
 * Throws if loaded state violates this so we fail fast instead of displaying wrong values.
 */
function assertPortfolioBitcoinUnits(
    companies: Map<string, Company>,
    macro: { monetaryStandard?: string; btcCirculatingSupply?: number }
): void {
    if (macro?.monetaryStandard !== 'bitcoin') return;
    const supply = macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    if (supply == null || supply <= 0) return;
    const displaySupply = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
    if (displaySupply <= 0) return;
    let totalHeld = 0;
    for (const company of companies.values()) {
        if (!company.portfolio || typeof company.portfolio !== 'object') continue;
        const raw = company.portfolio.bitcoin ?? 0;
        if (Number.isFinite(raw) && raw > 0) totalHeld += raw;
    }
    if (totalHeld > displaySupply) {
        throw new Error(
            `Invalid state: total portfolio.bitcoin (${totalHeld}) exceeds allocable supply (${displaySupply}). ` +
                `portfolio.bitcoin must be in BTC, not satoshis.`
        );
    }
}

interface SerializedGameState {
    companies?: Record<string, Company> | Map<string, Company>;
    proposals?: Record<string, Proposal> | Map<string, Proposal>;
    config?: { startDate?: Date | string; [key: string]: unknown };
    currentDate?: Date | string;
    timeControl?: {
        baseRate?: number;
        playerVotes?: Record<string, number> | Map<string, number>;
    };
    eventLog?: Array<{ timestamp: Date | string; [key: string]: unknown }>;
    events?: BlackSwanEvent[];
    macro?: Parameters<typeof deserializeMacroState>[0];
    macroHistory?: Array<{ date: Date | string; indicators: unknown }>;
    [key: string]: unknown;
}

function deserializeTimeControl(serialized: SerializedGameState): TimeControlImpl {
    if (serialized.timeControl instanceof TimeControlImpl) {
        return serialized.timeControl;
    }
    if (serialized.timeControl == null) {
        throw new Error('timeControl is required');
    }
    const baseRate = serialized.timeControl.baseRate;
    if (typeof baseRate !== 'number' || baseRate <= 0) {
        throw new Error(`timeControl.baseRate must be a positive number, got: ${baseRate}`);
    }
    const timeControl = new TimeControlImpl(baseRate);
    restorePlayerVotes(serialized.timeControl.playerVotes, timeControl);
    return timeControl;
}

function restorePlayerVotes(
    rawPlayerVotes: Record<string, number> | Map<string, number> | undefined,
    timeControl: TimeControlImpl
): void {
    if (!rawPlayerVotes) return;
    const playerVotes = rawPlayerVotes instanceof Map ? rawPlayerVotes : objectToMap<string, number>(rawPlayerVotes);
    for (const [playerId, rate] of playerVotes) {
        timeControl.setPlayerVote(playerId, rate);
    }
}

function validateCompaniesShares(companies: Map<string, Company>): void {
    for (const company of companies.values()) {
        if (company.sharesOutstanding == null || company.sharesOutstanding <= 0) {
            throw new Error(`Invalid sharesOutstanding for company ${company.id}: ${company.sharesOutstanding}`);
        }
    }
}

function deserializeEventLog(eventLog: SerializedGameState['eventLog']): GameEvent[] {
    const list = eventLog || [];
    return list.map(
        event =>
            ({
                ...event,
                timestamp: deserializeDate(event.timestamp)
            }) as GameEvent
    );
}

function deserializeMacroHistory(macroHistory: SerializedGameState['macroHistory']): MacroHistoryEntry[] {
    const list = macroHistory || [];
    return list.map(
        (entry): MacroHistoryEntry => ({
            date: deserializeDate(entry.date),
            indicators: entry.indicators as MacroHistoryEntry['indicators']
        })
    );
}

export function deserializeGameState(data: SerializedGameState | GameState | GameStateData): GameState {
    if (data.companies instanceof Map) {
        return data as GameState;
    }

    const serialized = data as SerializedGameState;
    const companies = objectToMap<string, Company>(serialized.companies || {});
    const proposals = objectToMap<string, Proposal>(serialized.proposals || {});
    const currentDate = deserializeDate(serialized.currentDate);
    const timeControl = deserializeTimeControl(serialized);

    CompanyDeserializer.deserializeCompanies(companies);
    validateCompaniesShares(companies);

    const eventLog = deserializeEventLog(serialized.eventLog);
    const macro = serialized.macro
        ? deserializeMacroState(serialized.macro as Parameters<typeof deserializeMacroState>[0])
        : serialized.macro;
    if (macro) {
        assertPortfolioBitcoinUnits(companies, macro);
    }
    const macroHistory = deserializeMacroHistory(serialized.macroHistory);
    const events: BlackSwanEvent[] = serialized.events ?? [];

    const rawConfig = serialized.config
        ? {
              ...serialized.config,
              startDate: deserializeDate(serialized.config.startDate as string | Date)
          }
        : serialized.config;

    const config =
        rawConfig != null ? normalizeGameConfiguration(rawConfig as GameConfiguration) : rawConfig;

    return {
        ...serialized,
        companies,
        proposals,
        config,
        currentDate,
        timeControl,
        events,
        eventLog: eventLog || [],
        macro: macro || serialized.macro,
        macroHistory: macroHistory || []
    } as GameState;
}
