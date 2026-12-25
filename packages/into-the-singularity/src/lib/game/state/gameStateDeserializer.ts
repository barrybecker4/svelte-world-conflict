/**
 * Deserialize game state from JSON format back to proper Map structures.
 * Shared utility for both client and server.
 *
 * Required (throws if missing or invalid): currentDate, timeControl with non-negative baseRate, each company's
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
} from '#lib/game/types.js';
import { TimeControlImpl } from '#lib/game/time/TimeControl.js';
import { objectToMap, deserializeDate } from '#lib/game/utils/serializationUtils.js';
import { CompanyDeserializer } from '#lib/game/utils/CompanyDeserializer.js';
import { deserializeMacroState } from '#lib/game/state/gameStateDeserializerMacro.js';
import { normalizeGameConfiguration } from '#lib/game/state/normalizeGameConfiguration.js';
import type { GameConfiguration } from '#lib/game/types.js';
import { DEFAULT_MAX_TIME_RATE } from '#lib/game/constants/index.js';
import { assertPortfolioBitcoinUnits } from '#lib/game/state/portfolioBitcoinInvariant.js';
import {
    applySavedGlobalProgressToTechCatalog,
    backfillAchievedMilestoneDates
} from '#lib/game/techTree/techMilestoneCatalogSync.js';
import type { TechMilestone } from '#lib/game/techTree/techTreeMilestonesTypes.js';
import { normalizeCompanyMoneyFields, normalizeMacroWholeUnitFields } from '#lib/game/utils/moneyRounding.js';
import { normalizeMacroPolicyShape } from '#lib/game/state/normalizeMacroPolicyShape.js';

interface SerializedGameState {
    companies?: Record<string, Company> | Map<string, Company>;
    proposals?: Record<string, Proposal> | Map<string, Proposal>;
    config?: { startDate?: Date | string; [key: string]: unknown };
    currentDate?: Date | string;
    timeControl?: {
        baseRate?: number;
        playerVotes?: Record<string, number> | Map<string, number>;
        /** Present on wire format from serializeGameState; not stored on TimeControlImpl. */
        actualRate?: number;
    };
    eventLog?: Array<{ timestamp: Date | string; [key: string]: unknown }>;
    events?: BlackSwanEvent[];
    macro?: Parameters<typeof deserializeMacroState>[0];
    macroHistory?: Array<{ date: Date | string; indicators: unknown }>;
    [key: string]: unknown;
}

function toCompanyAndProposalMaps(serialized: SerializedGameState): {
    companies: Map<string, Company>;
    proposals: Map<string, Proposal>;
} {
    return {
        companies: objectToMap<string, Company>(serialized.companies || {}),
        proposals: objectToMap<string, Proposal>(serialized.proposals || {})
    };
}

function deserializeTimeControl(serialized: SerializedGameState, maxVoteRate: number): TimeControlImpl {
    if (serialized.timeControl instanceof TimeControlImpl) {
        return serialized.timeControl;
    }
    if (serialized.timeControl == null) {
        throw new Error('timeControl is required');
    }
    const baseRate = serialized.timeControl.baseRate;
    if (typeof baseRate !== 'number' || !Number.isFinite(baseRate) || baseRate < 0) {
        throw new Error(`timeControl.baseRate must be a non-negative number, got: ${baseRate}`);
    }
    const timeControl = new TimeControlImpl(baseRate, maxVoteRate);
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

/**
 * Wire `timeControl.playerVotes` from `company.timeVote` when a founder has no vote entry.
 * Simulation uses `timeControl` only; a missing entry can make the server run at base rate or
 * leave a stale 0 from other flows while the company row still reflects the player's rate.
 */
function syncTimeControlVotesFromCompanies(state: GameState): void {
    const tc = state.timeControl;
    if (!tc?.setPlayerVote) return;
    for (const company of state.companies.values()) {
        if (company.status !== 'active') continue;
        const founderId = company.founderId;
        if (!founderId) continue;
        const vote = company.timeVote;
        if (typeof vote !== 'number' || !Number.isFinite(vote)) continue;
        if (!tc.playerVotes.has(founderId)) {
            tc.setPlayerVote(founderId, vote);
            const stored = tc.playerVotes.get(founderId);
            if (typeof stored === 'number' && Number.isFinite(stored)) {
                company.timeVote = stored;
            }
        }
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

function readServerActualTimeRateFromSerialized(timeControl: SerializedGameState['timeControl']): number | undefined {
    if (timeControl == null || timeControl instanceof TimeControlImpl) return undefined;
    const ar = (timeControl as { actualRate?: unknown }).actualRate;
    return typeof ar === 'number' && Number.isFinite(ar) ? ar : undefined;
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
        const gs = data as GameState;
        if (gs.macro) {
            normalizeMacroWholeUnitFields(gs.macro);
            normalizeMacroPolicyShape(gs.macro);
            // Do not prune pending policy by macro gates here: clients apply server-authoritative
            // pending rows over WS while local fiatConfidence can still be stale (#540).
            // Server hydration/simulation still prune via hydrateGameState / macroAndEvents.
            backfillAchievedMilestoneDates(gs.macro, gs.config?.startDate ?? gs.currentDate);
        }
        for (const c of gs.companies.values()) {
            normalizeCompanyMoneyFields(c, gs.macro);
        }
        /**
         * Live `GameState` carries authoritative `techMilestones` (cloned catalog advanced on the server).
         * The research UI reads `globalProgress` from the module-level `TECH_MILESTONES` array; JSON
         * deserialization merges saved progress into that module, but updates that pass an already
         * materialized `GameState` (e.g. `companies` as Map) used to skip this step and left the module
         * stale — often showing full progress bars. Keep the module aligned whenever we apply a full
         * in-memory snapshot.
         */
        applySavedGlobalProgressToTechCatalog(gs.techMilestones);
        syncTimeControlVotesFromCompanies(gs);
        return gs;
    }

    const serialized = data as SerializedGameState;
    const { companies, proposals } = toCompanyAndProposalMaps(serialized);
    const currentDate = deserializeDate(serialized.currentDate);

    const rawConfigEarly = serialized.config
        ? {
              ...serialized.config,
              startDate: deserializeDate(serialized.config.startDate as string | Date)
          }
        : undefined;
    const configEarly =
        rawConfigEarly != null ? normalizeGameConfiguration(rawConfigEarly as GameConfiguration) : undefined;
    const timeControl = deserializeTimeControl(serialized, configEarly?.maxTimeRate ?? DEFAULT_MAX_TIME_RATE);

    CompanyDeserializer.deserializeCompanies(companies);
    validateCompaniesShares(companies);

    const eventLog = deserializeEventLog(serialized.eventLog);
    const macro = serialized.macro
        ? deserializeMacroState(serialized.macro as Parameters<typeof deserializeMacroState>[0])
        : serialized.macro;
    if (macro) {
        normalizeMacroWholeUnitFields(macro);
        for (const company of companies.values()) {
            normalizeCompanyMoneyFields(company, macro);
        }
        assertPortfolioBitcoinUnits(companies, macro);
    }
    const macroHistory = deserializeMacroHistory(serialized.macroHistory);
    const events: BlackSwanEvent[] = serialized.events ?? [];

    const config = configEarly;

    if (macro) {
        backfillAchievedMilestoneDates(macro, config?.startDate ?? currentDate);
        normalizeMacroPolicyShape(macro);
        // Server-authoritative pending rows must survive client deserialize (#540).
    }
    applySavedGlobalProgressToTechCatalog(serialized.techMilestones as TechMilestone[] | undefined);

    const serverActualTimeRate = readServerActualTimeRateFromSerialized(serialized.timeControl);

    const state = {
        ...serialized,
        companies,
        proposals,
        config,
        currentDate,
        timeControl,
        events,
        eventLog,
        macro: macro || serialized.macro,
        macroHistory: macroHistory || [],
        ...(serverActualTimeRate !== undefined && { serverActualTimeRate })
    } as unknown as GameState;
    syncTimeControlVotesFromCompanies(state);
    return state;
}
