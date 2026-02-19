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
    ActiveEvent,
    PendingCascade,
    MacroHistoryEntry,
    Company,
    Proposal,
    BlackSwanEvent,
    PendingPolicyQuestion,
    PolicyDecision,
    MacroState
} from '$lib/game/types';
import { TimeControlImpl } from '$lib/game/time/TimeControl';
import { objectToMap, deserializeDate } from '$lib/game/utils/serializationUtils';
import { CompanyDeserializer } from '$lib/game/utils/CompanyDeserializer';
import { BTC_AVAILABLE_SUPPLY } from '$lib/game/constants/gameConstants';

const TECH_CATEGORIES = ['ai', 'robotics', 'energy', 'biotech', 'neurotech', 'quantum', 'space', 'economic'] as const;

function normalizeTechProgressMultiplier(raw: unknown): Record<string, number> {
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        const rec = raw as Record<string, number>;
        const result: Record<string, number> = {};
        for (const c of TECH_CATEGORIES) {
            result[c] = typeof rec[c] === 'number' ? rec[c] : 1.0;
        }
        return result;
    }
    const global = typeof raw === 'number' ? raw : 1.0;
    return Object.fromEntries(TECH_CATEGORIES.map(c => [c, global]));
}

function deserializeActiveEvents(activeEvents: unknown): ActiveEvent[] {
    if (!Array.isArray(activeEvents)) return [];
    return activeEvents.map((event: { startDate?: unknown; endDate?: unknown; [k: string]: unknown }) => ({
        ...event,
        startDate: deserializeDate(event.startDate as string | Date),
        endDate: event.endDate ? deserializeDate(event.endDate as string | Date) : null
    })) as ActiveEvent[];
}

function deserializePendingCascades(pendingCascades: unknown): PendingCascade[] {
    if (!Array.isArray(pendingCascades)) return [];
    return pendingCascades.map((cascade: { triggerDate?: unknown; [k: string]: unknown }) => ({
        ...cascade,
        triggerDate: deserializeDate(cascade.triggerDate as string | Date)
    })) as PendingCascade[];
}

function deserializeMacroPolicyState(m: SerializedGameState['macro']): {
    policyDecisions: Map<string, PolicyDecision>;
    pendingPolicyQuestions: PendingPolicyQuestion[];
    bootVotes: Set<string>;
} {
    const raw = m || {};
    const policyDecisions =
        raw.policyDecisions && typeof raw.policyDecisions === 'object' && !(raw.policyDecisions instanceof Map)
            ? objectToMap<string, PolicyDecision>(raw.policyDecisions as Record<string, PolicyDecision>)
            : new Map<string, PolicyDecision>();

    const pendingPolicyQuestions = Array.isArray(raw.pendingPolicyQuestions)
        ? (raw.pendingPolicyQuestions as Array<Record<string, unknown>>).map(pq => {
              const votes =
                  pq.votes && typeof pq.votes === 'object' && !(pq.votes instanceof Map)
                      ? objectToMap<string, { vote: 'yes' | 'no'; lobbyDollars: number }>(
                            pq.votes as Record<string, { vote: 'yes' | 'no'; lobbyDollars: number }>
                        )
                      : new Map();
              return {
                  ...pq,
                  votes,
                  deadline: deserializeDate(pq.deadline as string | Date),
                  voteDeadlineAt: typeof pq.voteDeadlineAt === 'number' ? pq.voteDeadlineAt : undefined
              } as PendingPolicyQuestion;
          })
        : [];

    const bootVotes = Array.isArray(raw.bootVotes)
        ? new Set(raw.bootVotes as string[])
        : raw.bootVotes instanceof Set
          ? raw.bootVotes
          : new Set<string>();

    return { policyDecisions, pendingPolicyQuestions, bootVotes };
}

function deserializeOptionalDate(value: unknown): Date | undefined {
    return value ? deserializeDate(value as string | Date) : undefined;
}

/**
 * Deserialize macro state including policy Maps
 */
function deserializeMacroState(macro: SerializedGameState['macro']): MacroState {
    const m = macro || {};
    const { policyDecisions, pendingPolicyQuestions, bootVotes } = deserializeMacroPolicyState(m);
    return {
        ...m,
        initialStockIndex: typeof m.initialStockIndex === 'number' ? m.initialStockIndex : 5000,
        activeEvents: deserializeActiveEvents(m.activeEvents),
        pendingCascades: deserializePendingCascades(m.pendingCascades),
        lastGdpUpdate: deserializeOptionalDate(m.lastGdpUpdate),
        lastInflationUpdate: deserializeOptionalDate(m.lastInflationUpdate),
        lastUnemploymentUpdate: deserializeOptionalDate(m.lastUnemploymentUpdate),
        lastInterestRateUpdate: deserializeOptionalDate(m.lastInterestRateUpdate),
        lastBitcoinAdoptionUpdate: deserializeOptionalDate(m.lastBitcoinAdoptionUpdate),
        lastBtcSupplyDecay: deserializeOptionalDate(m.lastBtcSupplyDecay),
        globalGdp: typeof m.globalGdp === 'number' ? m.globalGdp : 100_000_000_000_000,
        btcCirculatingSupply:
            typeof m.btcCirculatingSupply === 'number' ? m.btcCirculatingSupply : BTC_AVAILABLE_SUPPLY,
        policyDecisions,
        pendingPolicyQuestions,
        techProgressMultiplier: normalizeTechProgressMultiplier(m.techProgressMultiplier),
        bootVotes
    } as MacroState;
}

/**
 * Serialized game state format (from JSON)
 */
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
    macro?: {
        activeEvents?: Array<{ startDate: Date | string; endDate?: Date | string | null; [key: string]: unknown }>;
        pendingCascades?: Array<{ triggerDate: Date | string; [key: string]: unknown }>;
        lastGdpUpdate?: Date | string;
        lastInflationUpdate?: Date | string;
        lastUnemploymentUpdate?: Date | string;
        lastInterestRateUpdate?: Date | string;
        lastBitcoinAdoptionUpdate?: Date | string;
        policyDecisions?: Record<string, PolicyDecision> | Map<string, PolicyDecision>;
        pendingPolicyQuestions?: Array<Record<string, unknown>>;
        [key: string]: unknown;
    };
    macroHistory?: Array<{ date: Date | string; indicators: unknown }>;
    [key: string]: unknown;
}

/**
 * Deserialize game state from JSON (converts objects back to Maps)
 */
export function deserializeGameState(data: SerializedGameState | GameState | GameStateData): GameState {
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

    // Deserialize timeControl (required; baseRate must be a positive number)
    let timeControl: TimeControlImpl;
    if (serialized.timeControl instanceof TimeControlImpl) {
        timeControl = serialized.timeControl;
    } else {
        if (serialized.timeControl == null) {
            throw new Error('timeControl is required');
        }
        const baseRate = serialized.timeControl.baseRate;
        if (typeof baseRate !== 'number' || baseRate <= 0) {
            throw new Error(`timeControl.baseRate must be a positive number, got: ${baseRate}`);
        }
        timeControl = new TimeControlImpl(baseRate);

        if (serialized.timeControl.playerVotes) {
            // Handle both Map and Record formats
            let playerVotes: Map<string, number>;
            if (serialized.timeControl.playerVotes instanceof Map) {
                playerVotes = serialized.timeControl.playerVotes;
            } else {
                playerVotes = objectToMap<string, number>(serialized.timeControl.playerVotes);
            }

            for (const [playerId, rate] of playerVotes) {
                timeControl.setPlayerVote(playerId, rate);
            }
        }
    }

    // Deserialize company Maps
    CompanyDeserializer.deserializeCompanies(companies);

    for (const company of companies.values()) {
        if (company.sharesOutstanding == null || company.sharesOutstanding <= 0) {
            throw new Error(
                `Invalid sharesOutstanding for company ${company.id}: ${company.sharesOutstanding}`
            );
        }
        const wb = company.weeklyBudget as unknown as Record<string, unknown>;
        if (wb && typeof wb.maWarChestPercent === 'number') {
            const prevReserve = typeof wb.reservePercent === 'number' ? wb.reservePercent : 0;
            wb.reservePercent = Math.min(100, prevReserve + wb.maWarChestPercent);
            delete wb.maWarChestPercent;
        }
    }

    // Deserialize eventLog dates
    const eventLog: GameEvent[] = (serialized.eventLog || []).map(
        event =>
            ({
                ...event,
                timestamp: deserializeDate(event.timestamp)
            }) as GameEvent
    );

    // Deserialize macro.activeEvents, pendingCascades, and policy state
    const macro = serialized.macro
        ? deserializeMacroState(serialized.macro as SerializedGameState['macro'])
        : serialized.macro;

    // Deserialize macroHistory dates
    const macroHistory: MacroHistoryEntry[] = (serialized.macroHistory || []).map(
        (entry): MacroHistoryEntry => ({
            date: deserializeDate(entry.date),
            indicators: entry.indicators as MacroHistoryEntry['indicators']
        })
    );

    // events is optional; server restores from catalog when absent; client does not use it
    const events: BlackSwanEvent[] = serialized.events ?? [];

    const config = serialized.config
        ? { ...serialized.config, startDate: deserializeDate(serialized.config.startDate as string | Date) }
        : serialized.config;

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
