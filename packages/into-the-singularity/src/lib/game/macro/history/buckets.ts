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
