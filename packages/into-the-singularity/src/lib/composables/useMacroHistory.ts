/**
 * Fetch macro history for chart pages with period-based refresh.
 * Reduces worker payload by fetching on-demand instead of via broadcast.
 */

import type { MacroHistoryEntry } from '$lib/game/types';
import type { TimePeriod } from '$lib/game/macro/macroHistory';
import {
    MACRO_HISTORY_REFRESH_MS_WEEK_MONTH_YEAR,
    MACRO_HISTORY_REFRESH_MS_5YEARS
} from '$lib/game/constants/gameConstants';

export interface MacroHistoryFetchResult {
    macroHistory: MacroHistoryEntry[];
    currentDate: Date | string;
}

function getRefreshIntervalMs(period: TimePeriod): number {
    if (period === '5years') return MACRO_HISTORY_REFRESH_MS_5YEARS;
    return MACRO_HISTORY_REFRESH_MS_WEEK_MONTH_YEAR;
}

function parseMacroHistoryResponse(
    data: { macroHistory?: MacroHistoryEntry[]; currentDate?: string }
): MacroHistoryFetchResult {
    const history = data.macroHistory ?? [];
    const fallbackDate = new Date();
    const currentDate = data.currentDate ?? fallbackDate.toISOString();
    return { macroHistory: history, currentDate };
}

/**
 * Fetch macro history from API. Returns null on error.
 */
export async function fetchMacroHistory(
    gameId: string
): Promise<MacroHistoryFetchResult | null> {
    try {
        const url = `/api/game/${gameId}/macro-history`;
        const response = await fetch(url, { cache: 'no-store' });
        if (!response.ok) return null;
        const raw = await response.json();
        const data = raw as { macroHistory?: MacroHistoryEntry[]; currentDate?: string };
        return parseMacroHistoryResponse(data);
    } catch {
        return null;
    }
}

export { getRefreshIntervalMs };
