import type { MacroHistoryEntry } from '$lib/game/types';
import type { TimePeriod } from './shared';
import { toEntryDate } from './shared';

function subtractDays(date: Date, days: number): Date {
    const result = new Date(date);
    result.setDate(result.getDate() - days);
    return result;
}

function subtractYears(date: Date, years: number): Date {
    const result = new Date(date);
    result.setFullYear(result.getFullYear() - years);
    return result;
}

function getEarliestEntryDate(history: MacroHistoryEntry[]): Date {
    return history.reduce((earliest, entry) => {
        const date = toEntryDate(entry);
        if (date < earliest) return date;
        return earliest;
    }, toEntryDate(history[0]));
}

function getFiveYearsStartDate(
    endDate: Date,
    history: MacroHistoryEntry[]
): Date {
    const fiveYearsAgo = subtractYears(endDate, 5);
    const earliestEntryDate = getEarliestEntryDate(history);
    if (fiveYearsAgo > earliestEntryDate) return fiveYearsAgo;
    return earliestEntryDate;
}

export function getStartDateForPeriod(
    period: TimePeriod,
    endDate: Date,
    history: MacroHistoryEntry[]
): Date {
    if (period === 'week') return subtractDays(endDate, 7);
    if (period === 'month') return subtractDays(endDate, 30);
    if (period === 'year') return subtractYears(endDate, 1);
    if (period === '5years') return getFiveYearsStartDate(endDate, history);

    const exhaustive: never = period;
    throw new Error(`Unknown period: ${exhaustive}`);
}
