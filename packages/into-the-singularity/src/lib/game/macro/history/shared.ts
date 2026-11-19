import type { MacroHistoryEntry, MacroHistorySnapshot } from '#lib/game/types.js';
import { deserializeDate } from '#lib/game/utils/serializationUtils.js';

export type TimePeriod = 'week' | 'month' | 'year' | '5years';

export interface AggregatedDataPoint {
    date: Date;
    indicators: MacroHistorySnapshot;
    label: string;
}

export function toEntryDate(entry: MacroHistoryEntry): Date {
    return deserializeDate(entry.date);
}

export function filterHistoryByDateRange(
    history: MacroHistoryEntry[],
    startDate: Date,
    endDate: Date
): MacroHistoryEntry[] {
    return history.filter(entry => {
        const date = toEntryDate(entry);
        return date >= startDate && date <= endDate;
    });
}

export function sortByDate(points: AggregatedDataPoint[]): AggregatedDataPoint[] {
    const copy = [...points];
    copy.sort((left, right) => left.date.getTime() - right.date.getTime());
    return copy;
}
