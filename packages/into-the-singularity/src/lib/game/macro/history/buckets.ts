import type { MacroHistoryEntry } from '$lib/game/types';
import { formatDateLabel } from './labels';
import {
    type AggregatedDataPoint,
    filterHistoryByDateRange,
    sortByDate,
    toEntryDate
} from './shared';

const MS_PER_4_WEEKS = 28 * 24 * 60 * 60 * 1000;

function toDailyPoint(entry: MacroHistoryEntry): AggregatedDataPoint {
    const date = toEntryDate(entry);
    return {
        date,
        indicators: entry.indicators,
        label: formatDateLabel(date, 'day')
    };
}

export function aggregateDailyData(
    history: MacroHistoryEntry[],
    startDate: Date,
    endDate: Date
): AggregatedDataPoint[] {
    return filterHistoryByDateRange(history, startDate, endDate).map(toDailyPoint);
}

const LAST_MONTH_BUCKETS = 10;

export function aggregateLastMonthInto10Buckets(
    history: MacroHistoryEntry[],
    startDate: Date,
    endDate: Date
): AggregatedDataPoint[] {
    const filtered = filterHistoryByDateRange(history, startDate, endDate);
    if (filtered.length === 0) return [];

    const startTime = startDate.getTime();
    const endTime = endDate.getTime();
    const span = endTime - startTime;

    const bucketLatest: (MacroHistoryEntry | null)[] = Array(LAST_MONTH_BUCKETS).fill(null);
    for (const entry of filtered) {
        const t = toEntryDate(entry).getTime();
        if (t < startTime || t > endTime) continue;
        const idx = Math.min(
            LAST_MONTH_BUCKETS - 1,
            Math.floor((t - startTime) / (span / LAST_MONTH_BUCKETS))
        );
        const existing = bucketLatest[idx];
        if (!existing || toEntryDate(entry).getTime() > toEntryDate(existing).getTime()) {
            bucketLatest[idx] = entry;
        }
    }

    const points: AggregatedDataPoint[] = [];
    let lastPoint: AggregatedDataPoint | null = null;
    const sortedByDate = [...filtered].sort(
        (a, b) => toEntryDate(a).getTime() - toEntryDate(b).getTime()
    );
    const earliestEntry = sortedByDate[0];

    for (let i = 0; i < LAST_MONTH_BUCKETS; i++) {
        const entry = bucketLatest[i];
        if (entry) {
            const date = toEntryDate(entry);
            lastPoint = {
                date,
                indicators: entry.indicators,
                label: formatDateLabel(date, 'day')
            };
            points.push(lastPoint);
        } else if (lastPoint) {
            const bucketMid = new Date(startTime + (i + 0.5) * (span / LAST_MONTH_BUCKETS));
            lastPoint = {
                date: bucketMid,
                indicators: lastPoint.indicators,
                label: formatDateLabel(bucketMid, 'day')
            };
            points.push(lastPoint);
        } else {
            const bucketMid = new Date(startTime + (i + 0.5) * (span / LAST_MONTH_BUCKETS));
            lastPoint = {
                date: bucketMid,
                indicators: earliestEntry.indicators,
                label: formatDateLabel(bucketMid, 'day')
            };
            points.push(lastPoint);
        }
    }
    return points;
}

function get4WeekBucketKey(date: Date): number {
    return Math.floor(date.getTime() / MS_PER_4_WEEKS);
}

function groupBy4WeekBucket(entries: MacroHistoryEntry[]): Map<number, MacroHistoryEntry[]> {
    const groups = new Map<number, MacroHistoryEntry[]>();
    for (const entry of entries) {
        const key = get4WeekBucketKey(toEntryDate(entry));
        const bucket = groups.get(key) ?? [];
        bucket.push(entry);
        groups.set(key, bucket);
    }
    return groups;
}

function getFirstEntryByDate(entries: MacroHistoryEntry[]): MacroHistoryEntry {
    return [...entries].sort(
        (a, b) => toEntryDate(a).getTime() - toEntryDate(b).getTime()
    )[0];
}

function to4WeekPoint(
    bucketKey: number,
    entries: MacroHistoryEntry[]
): AggregatedDataPoint {
    const date = new Date(bucketKey * MS_PER_4_WEEKS);
    const firstEntry = getFirstEntryByDate(entries);
    return {
        date,
        indicators: firstEntry.indicators,
        label: formatDateLabel(date, 'month')
    };
}

export function aggregateBy4WeekBuckets(
    history: MacroHistoryEntry[],
    startDate: Date,
    endDate: Date
): AggregatedDataPoint[] {
    const filteredEntries = filterHistoryByDateRange(history, startDate, endDate);
    if (filteredEntries.length === 0) return [];

    const groups = groupBy4WeekBucket(filteredEntries);
    const sortedKeys = Array.from(groups.keys()).sort((left, right) => left - right);
    return sortedKeys.map(key => to4WeekPoint(key, groups.get(key)!));
}

function getHalfYearKey(date: Date): number {
    return date.getFullYear() * 2 + Math.floor(date.getMonth() / 6);
}

function groupByHalfYear(entries: MacroHistoryEntry[]): Map<number, MacroHistoryEntry[]> {
    const groups = new Map<number, MacroHistoryEntry[]>();
    for (const entry of entries) {
        const key = getHalfYearKey(toEntryDate(entry));
        const bucket = groups.get(key) ?? [];
        bucket.push(entry);
        groups.set(key, bucket);
    }
    return groups;
}

function getFirstEntry(entries: MacroHistoryEntry[]): MacroHistoryEntry {
    return [...entries].sort((left, right) => {
        return toEntryDate(left).getTime() - toEntryDate(right).getTime();
    })[0];
}

function toHalfYearPoint(key: number, entries: MacroHistoryEntry[]): AggregatedDataPoint {
    const firstEntry = getFirstEntry(entries);
    const date = new Date(Math.floor(key / 2), (key % 2) * 6, 1);
    return {
        date,
        indicators: firstEntry.indicators,
        label: formatDateLabel(date, 'halfYear')
    };
}

export function aggregateHalfYearlyData(
    history: MacroHistoryEntry[],
    startDate: Date,
    endDate: Date
): AggregatedDataPoint[] {
    const filteredEntries = filterHistoryByDateRange(history, startDate, endDate);
    if (filteredEntries.length === 0) return [];

    const groups = groupByHalfYear(filteredEntries);
    const points = Array.from(groups.entries()).map(([key, entries]) => {
        return toHalfYearPoint(key, entries);
    });
    return sortByDate(points);
}
