import type { MacroHistoryEntry } from '#lib/game/types.js';
import type { TimePeriod } from '#lib/game/macro/macroHistory.js';
import {
    MACRO_HISTORY_REFRESH_MS_WEEK_MONTH_YEAR,
    MACRO_HISTORY_REFRESH_MS_5YEARS
} from '#lib/game/constants/gameConstants.js';
import { logger } from 'multiplayer-framework/shared';

export interface MacroHistoryFetchResult {
    macroHistory: MacroHistoryEntry[];
    currentDate: Date | string;
}

export function getChartMacroHistory(
    fetchedHistory: MacroHistoryFetchResult | null,
    broadcastHistory: MacroHistoryEntry[]
): MacroHistoryEntry[] {
    const apiHistory = fetchedHistory?.macroHistory ?? [];
    if (apiHistory.length > 0) return apiHistory;
    return broadcastHistory;
}

export function getChartCurrentDate(
    fetchedHistory: MacroHistoryFetchResult | null,
    broadcastCurrentDate: Date | string | null | undefined
): Date | string {
    const apiCurrentDate = fetchedHistory?.currentDate;
    if (apiCurrentDate != null) return apiCurrentDate;
    if (broadcastCurrentDate != null) return broadcastCurrentDate;
    return new Date();
}

export function shouldStoreFetchedMacroHistory(
    currentHistory: MacroHistoryFetchResult | null,
    nextHistory: MacroHistoryFetchResult
): boolean {
    const currentCount = currentHistory?.macroHistory.length ?? 0;
    return nextHistory.macroHistory.length >= currentCount;
}

export function getRefreshIntervalMs(period: TimePeriod): number {
    if (period === '5years') return MACRO_HISTORY_REFRESH_MS_5YEARS;
    return MACRO_HISTORY_REFRESH_MS_WEEK_MONTH_YEAR;
}

function parseMacroHistoryResponse(data: {
    macroHistory?: MacroHistoryEntry[];
    currentDate?: string;
}): MacroHistoryFetchResult {
    const history = data.macroHistory ?? [];
    const fallbackDate = new Date().toISOString();
    const currentDate = data.currentDate ?? fallbackDate;
    return { macroHistory: history, currentDate };
}

export async function fetchMacroHistory(gameId: string): Promise<MacroHistoryFetchResult | null> {
    try {
        const url = `/api/game/${gameId}/macro-history`;
        const response = await fetch(url, { cache: 'no-store' });
        if (!response.ok) return null;
        const raw = await response.json();
        const data = raw as { macroHistory?: MacroHistoryEntry[]; currentDate?: string };
        return parseMacroHistoryResponse(data);
    } catch (error) {
        logger.warn('Failed to fetch macro history:', error);
        return null;
    }
}
