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
import { filterHistoryByDateRange } from './history/shared';

type Aggregator = (
    history: MacroHistoryEntry[],
    startDate: Date,
    endDate: Date
) => AggregatedDataPoint[];

function getAggregator(period: TimePeriod): Aggregator {
    if (period === 'week') return aggregateDailyData;
    if (period === 'month') return aggregateLastMonthInto10Buckets;
    if (period === 'year') return aggregateBy4WeekBuckets;
    if (period === '5years') return aggregateHalfYearlyData;

    const exhaustive: never = period;
    throw new Error(`Unknown period: ${exhaustive}`);
}

export function getHistoryForPeriod(
    history: MacroHistoryEntry[],
    period: TimePeriod,
    currentDate: Date
): AggregatedDataPoint[] {
    if (history.length === 0) return [];

    const endDate = new Date(currentDate);
    const startDate = getStartDateForPeriod(period, endDate, history);
    return getAggregator(period)(history, startDate, endDate);
}

export { averageIndicatorSnapshots, filterHistoryByDateRange };
export type { AggregatedDataPoint, TimePeriod };
