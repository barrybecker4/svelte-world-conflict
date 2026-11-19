import type { ErrorTypeSeries, StoredDailyStats, StoredStatsError } from '#lib/types.js';

const UNKNOWN_ERROR_TYPE = 'Unknown';

export function errorTypeOf(error: StoredStatsError): string {
    const type = error.type?.trim();
    return type && type.length > 0 ? type : UNKNOWN_ERROR_TYPE;
}

/** Build per-type daily counts for the date range; omit types with zero total. */
export function buildErrorSeriesByType(dayStats: Array<StoredDailyStats | null>): {
    errorCounts: number[];
    errorsByType: ErrorTypeSeries[];
} {
    const typeTotals = new Map<string, number>();
    const perDayByType: Array<Map<string, number>> = dayStats.map(stats => {
        const counts = new Map<string, number>();
        for (const error of stats?.errors ?? []) {
            const type = errorTypeOf(error);
            counts.set(type, (counts.get(type) ?? 0) + 1);
            typeTotals.set(type, (typeTotals.get(type) ?? 0) + 1);
        }
        return counts;
    });

    const types = [...typeTotals.keys()].sort((a, b) => a.localeCompare(b));
    const errorsByType: ErrorTypeSeries[] = types.map(type => ({
        type,
        counts: perDayByType.map(day => day.get(type) ?? 0)
    }));

    return {
        errorCounts: dayStats.map(stats => stats?.errors?.length ?? 0),
        errorsByType
    };
}
