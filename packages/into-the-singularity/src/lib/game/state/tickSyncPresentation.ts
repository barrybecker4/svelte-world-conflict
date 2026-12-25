/**
 * Simulation tick presentation builders for action-sync (ADR 0009).
 * Clients apply these deltas; full snapshots still arrive on join/resync.
 */

import type { GameState, GameStateData, PlayerRecord } from '#lib/game/types.js';
import type {
    SingularityActionPresentation,
    CompanyFinancialSync,
    MacroTickSync
} from '#lib/game/actions/types.js';
import type { GameEvent, SerializedGameEvent } from '#lib/game/types/events/gameEvent.js';
import { buildPolicySyncPresentation } from '#lib/game/state/policySyncPresentation.js';
import { resolveCompaniesMap } from '#lib/game/state/resolveCompaniesMap.js';

export type { CompanyFinancialSync, MacroTickSync };

export function serializeEventEntry(e: GameEvent): SerializedGameEvent {
    return {
        id: e.id,
        type: e.type,
        title: e.title,
        description: e.description,
        timestamp: e.timestamp instanceof Date ? e.timestamp.toISOString() : (e.timestamp as string),
        ...(e.severity !== undefined && { severity: e.severity }),
        ...(e.companyId !== undefined && { companyId: e.companyId }),
        ...(e.companyName !== undefined && { companyName: e.companyName }),
        ...(e.isGood !== undefined && { isGood: e.isGood }),
        ...(e.data !== undefined && { data: e.data })
    };
}

/** New events by id — length-based slicing misses appends once the log is capped. */
export function diffNewEventLogEntries(
    eventLog: GameEvent[] | undefined,
    prevEventIds: ReadonlySet<string>
): SerializedGameEvent[] {
    return (eventLog ?? []).filter(e => !prevEventIds.has(e.id)).map(serializeEventEntry);
}

export function collectEventLogIds(eventLog: GameEvent[] | undefined): Set<string> {
    return new Set((eventLog ?? []).map(e => e.id));
}

function macroHistoryDateKey(date: Date | string): string {
    return date instanceof Date ? date.toISOString() : String(date);
}

/** New macro history rows by date key — same cap issue as the event log. */
export function diffNewMacroHistoryEntries(
    macroHistory: GameState['macroHistory'] | undefined,
    prevDateKeys: ReadonlySet<string>
): Array<{ date: string; indicators: NonNullable<GameState['macroHistory']>[number]['indicators'] }> {
    return (macroHistory ?? [])
        .filter(entry => !prevDateKeys.has(macroHistoryDateKey(entry.date)))
        .map(entry => ({
            date: macroHistoryDateKey(entry.date),
            indicators: entry.indicators
        }));
}

export function collectMacroHistoryDateKeys(macroHistory: GameState['macroHistory'] | undefined): Set<string> {
    return new Set((macroHistory ?? []).map(entry => macroHistoryDateKey(entry.date)));
}

export function buildCompanyFinancialSync(state: GameState): Record<string, CompanyFinancialSync> {
    const out: Record<string, CompanyFinancialSync> = {};
    for (const company of resolveCompaniesMap(state).values()) {
        if (!company) continue;
        out[company.id] = {
            id: company.id,
            name: company.name,
            founderId: company.founderId,
            status: company.status,
            cash: company.cash,
            netWorth: company.netWorth,
            valuation: company.valuation,
            sharePrice: company.sharePrice,
            totalDebt: company.totalDebt ?? 0,
            valuationAtStartOfYear: company.valuationAtStartOfYear ?? 0,
            industry: company.industry,
            ...(company.isAI !== undefined && { isAI: company.isAI })
        };
    }
    return out;
}

export function buildMacroTickSync(state: GameState): MacroTickSync | undefined {
    const macro = state.macro;
    if (!macro || macro.fiatConfidence == null || macro.monetaryStandard == null) return undefined;
    return {
        fiatConfidence: macro.fiatConfidence,
        monetaryStandard: macro.monetaryStandard
    };
}

export function buildSimulationPresentation(
    state: GameState,
    players: PlayerRecord[],
    prevEventIds: ReadonlySet<string>,
    prevMacroHistoryDateKeys: ReadonlySet<string>,
    daysProcessed: number,
    policyResolved: boolean,
    gameCompleted: boolean
): SingularityActionPresentation {
    const newEventLogEntries = diffNewEventLogEntries(state.eventLog, prevEventIds);
    const newMacroHistoryEntries = diffNewMacroHistoryEntries(state.macroHistory, prevMacroHistoryDateKeys);
    const companiesFinancials = buildCompanyFinancialSync(state);
    const macroSync = buildMacroTickSync(state);

    return {
        tickCount: state.tickCount,
        currentDate: state.currentDate instanceof Date ? state.currentDate.toISOString() : String(state.currentDate),
        newEventLogEntries: newEventLogEntries.length > 0 ? newEventLogEntries : undefined,
        newMacroHistoryEntries: newMacroHistoryEntries.length > 0 ? newMacroHistoryEntries : undefined,
        companiesFinancials:
            Object.keys(companiesFinancials).length > 0 ? companiesFinancials : undefined,
        macroSync,
        daysProcessed,
        policyResolved,
        gameCompleted,
        ...buildPolicySyncPresentation(state, players, policyResolved)
    };
}

/** Merge slim company financials into wire-format `companies` without dropping other fields. */
export function applyCompanyFinancialSyncToData(
    state: GameStateData,
    companiesFinancials: Record<string, CompanyFinancialSync> | undefined
): void {
    if (!companiesFinancials) return;
    const companies = { ...(state.companies ?? {}) } as Record<string, Record<string, unknown>>;
    for (const [id, patch] of Object.entries(companiesFinancials)) {
        const prev = companies[id] ?? { id };
        companies[id] = {
            ...prev,
            id: patch.id,
            name: patch.name,
            founderId: patch.founderId,
            status: patch.status,
            cash: patch.cash,
            netWorth: patch.netWorth,
            valuation: patch.valuation,
            sharePrice: patch.sharePrice,
            totalDebt: patch.totalDebt,
            valuationAtStartOfYear: patch.valuationAtStartOfYear,
            industry: patch.industry,
            ...(patch.isAI !== undefined && { isAI: patch.isAI })
        };
    }
    state.companies = companies as GameStateData['companies'];
}

export function applyMacroTickSyncToData(state: GameStateData, macroSync: MacroTickSync | undefined): void {
    if (!macroSync) return;
    const macro = (state.macro ?? {}) as GameStateData['macro'];
    state.macro = {
        ...macro,
        fiatConfidence: macroSync.fiatConfidence,
        monetaryStandard: macroSync.monetaryStandard
    };
}
