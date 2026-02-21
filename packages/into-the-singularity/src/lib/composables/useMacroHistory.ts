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
    return period === '5years' ? MACRO_HISTORY_REFRESH_MS_5YEARS : MACRO_HISTORY_REFRESH_MS_WEEK_MONTH_YEAR;
}

/**
 * Fetch macro history from API. Returns null on error.
 */
export async function fetchMacroHistory(gameId: string): Promise<MacroHistoryFetchResult | null> {
    try {
        const res = await fetch(`/api/game/${gameId}/macro-history`, { cache: 'no-store' });
        if (!res.ok) return null;
        const data = (await res.json()) as { macroHistory?: MacroHistoryEntry[]; currentDate?: string };
        return {
            macroHistory: data.macroHistory || [],
            currentDate: data.currentDate || new Date().toISOString()
        };
    } catch {
        return null;
    }
}

export { getRefreshIntervalMs };
