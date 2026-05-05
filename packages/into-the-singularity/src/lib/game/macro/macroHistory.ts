import type { MacroHistoryEntry } from '../types';
import {
    aggregateBy4WeekBuckets,
    aggregateDailyData,
    aggregateHalfYearlyData,
    aggregateLastMonthInto10Buckets
} from './history/buckets';
import { getStartDateForPeriod } from './history/dateRanges';
import { averageIndicatorSnapshots } from './history/averageSnapshots';
import type { AggregatedDataPoint, TimePeriod } from './history/shared';
import { filterHistoryByDateRange, toEntryDate } from './history/shared';

type Aggregator = (history: MacroHistoryEntry[], startDate: Date, endDate: Date) => AggregatedDataPoint[];

function getAggregator(period: TimePeriod): Aggregator {
    if (period === 'week') return aggregateDailyData;
    if (period === 'month') return aggregateLastMonthInto10Buckets;
    if (period === 'year') return aggregateBy4WeekBuckets;
    if (period === '5years') return aggregateHalfYearlyData;

    const exhaustive: never = period;
    throw new Error(`Unknown period: ${exhaustive}`);
}

/**
 * When the rolling window (week/month) has no snapshots — e.g. the only recorded point is
 * just before the window — charts would get an empty series and fall back to a single synthetic
 * point + "Now" (two flat points). Pull the start back to include the latest snapshot at or
 * before endDate so aggregation can build a full series.
 */
function expandStartToLatestSnapshotBeforeEnd(
    history: MacroHistoryEntry[],
    period: TimePeriod,
    startDate: Date,
    endDate: Date
): Date {
    if (period !== 'week' && period !== 'month') return startDate;
    if (filterHistoryByDateRange(history, startDate, endDate).length > 0) return startDate;

    const endTime = endDate.getTime();
    let anchorTime: number | null = null;
    for (const entry of history) {
        const t = toEntryDate(entry).getTime();
        if (!Number.isFinite(t) || t > endTime) continue;
        if (anchorTime == null || t > anchorTime) anchorTime = t;
    }
    if (anchorTime == null || anchorTime >= startDate.getTime()) return startDate;
    return new Date(anchorTime);
}

export function getHistoryForPeriod(
    history: MacroHistoryEntry[],
    period: TimePeriod,
    currentDate: Date
): AggregatedDataPoint[] {
    if (history.length === 0) return [];

    const endDate = new Date(currentDate);
    const nominalStart = getStartDateForPeriod(period, endDate, history);
    const startDate = expandStartToLatestSnapshotBeforeEnd(history, period, nominalStart, endDate);
    return getAggregator(period)(history, startDate, endDate);
}

export { averageIndicatorSnapshots, filterHistoryByDateRange };
export type { AggregatedDataPoint, TimePeriod };
