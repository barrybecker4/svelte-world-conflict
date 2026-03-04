// Utility functions for macro history data aggregation and filtering

import type { MacroHistoryEntry, MacroHistorySnapshot } from '../types';
import { deserializeDate } from '../utils/serializationUtils';

export type TimePeriod = 'week' | 'month' | 'year' | '5years';

export interface AggregatedDataPoint {
    date: Date;
    indicators: MacroHistorySnapshot;
    label: string;
}

function toEntryDate(entry: MacroHistoryEntry): Date {
    const raw = entry.date as Date | string | undefined;
    return deserializeDate(raw);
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

function getWeekStartDate(endDate: Date, daysBack: number): Date {
    const start = new Date(endDate);
    start.setDate(start.getDate() - daysBack);
    return start;
}

function getOneYearAgo(endDate: Date): Date {
    const start = new Date(endDate);
    start.setFullYear(start.getFullYear() - 1);
    return start;
}

function getEarliestEntryDate(history: MacroHistoryEntry[]): Date {
    const first = history[0];
    return history.reduce(
        (earliest, entry) => {
            const entryDate = toEntryDate(entry);
            if (entryDate < earliest) return entryDate;
            return earliest;
        },
        toEntryDate(first)
    );
}

function getFiveYearsStartDate(endDate: Date, history: MacroHistoryEntry[]): Date {
    const fiveYearsAgo = new Date(endDate);
    fiveYearsAgo.setFullYear(fiveYearsAgo.getFullYear() - 5);
    const earliest = getEarliestEntryDate(history);
    if (fiveYearsAgo > earliest) return fiveYearsAgo;
    return earliest;
}

type AggregatorFn = (
    history: MacroHistoryEntry[],
    startDate: Date,
    endDate: Date
) => AggregatedDataPoint[];

function getStartDateForPeriod(
    period: TimePeriod,
    endDate: Date,
    history: MacroHistoryEntry[]
): Date {
    if (period === 'week') return getWeekStartDate(endDate, 7);
    if (period === 'month') return getWeekStartDate(endDate, 30);
    if (period === 'year') return getOneYearAgo(endDate);
    if (period === '5years') return getFiveYearsStartDate(endDate, history);
    const exhaustive: never = period;
    throw new Error(`Unknown period: ${exhaustive}`);
}

function getAggregatorForPeriod(period: TimePeriod): AggregatorFn {
    if (period === 'week' || period === 'month') return aggregateDailyData;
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
    return getAggregatorForPeriod(period)(history, startDate, endDate);
}

function mapEntryToDataPoint(entry: MacroHistoryEntry): AggregatedDataPoint {
    const entryDate = toEntryDate(entry);
    const indicators = entry.indicators;
    const label = formatDateLabel(entryDate, 'day');
    return { date: entryDate, indicators, label };
}

function aggregateDailyData(
    history: MacroHistoryEntry[],
    startDate: Date,
    endDate: Date
): AggregatedDataPoint[] {
    const filtered = filterHistoryByDateRange(history, startDate, endDate);
    return filtered.map(mapEntryToDataPoint);
}

function getWeekKey(date: Date): string {
    const weekStart = getWeekStart(date);
    const iso = weekStart.toISOString();
    return iso.split('T')[0];
}

function groupEntriesByWeek(entries: MacroHistoryEntry[]): Map<string, MacroHistoryEntry[]> {
    const groups = new Map<string, MacroHistoryEntry[]>();
    for (const entry of entries) {
        const date = toEntryDate(entry);
        const key = getWeekKey(date);
        if (!groups.has(key)) groups.set(key, []);
        const list = groups.get(key)!;
        list.push(entry);
    }
    return groups;
}

function mapWeekGroupToDataPoint(
    weekKey: string,
    entries: MacroHistoryEntry[]
): AggregatedDataPoint {
    const weekStart = new Date(weekKey);
    const snapshots = entries.map(entry => entry.indicators);
    const averaged = averageIndicatorSnapshots(snapshots);
    const label = formatDateLabel(weekStart, 'week');
    return { date: weekStart, indicators: averaged, label };
}

function sortByDate(points: AggregatedDataPoint[]): AggregatedDataPoint[] {
    const copy = [...points];
    copy.sort((a, b) => a.date.getTime() - b.date.getTime());
    return copy;
}

function aggregateWeeklyData(
    history: MacroHistoryEntry[],
    startDate: Date,
    endDate: Date
): AggregatedDataPoint[] {
    const filtered = filterHistoryByDateRange(history, startDate, endDate);
    if (filtered.length === 0) return [];
    const weeklyGroups = groupEntriesByWeek(filtered);
    const points = Array.from(weeklyGroups.entries()).map(([key, entries]) =>
        mapWeekGroupToDataPoint(key, entries)
    );
    return sortByDate(points);
}

const MS_PER_4_WEEKS = 28 * 24 * 60 * 60 * 1000;

/**
 * Stable 4-week period key anchored to the Unix epoch.
 * An entry always maps to the same key regardless of when the chart is rendered,
 * so bucket contents only change when new data is recorded (not every tick).
 */
function get4WeekPeriodKey(date: Date): number {
    return Math.floor(date.getTime() / MS_PER_4_WEEKS);
}

function groupEntriesBy4WeekBuckets(entries: MacroHistoryEntry[]): Map<number, MacroHistoryEntry[]> {
    const groups = new Map<number, MacroHistoryEntry[]>();
    for (const entry of entries) {
        const key = get4WeekPeriodKey(toEntryDate(entry));
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key)!.push(entry);
    }
    return groups;
}

function map4WeekBucketToDataPoint(
    bucketKey: number,
    entries: MacroHistoryEntry[]
): AggregatedDataPoint {
    const bucketStart = new Date(bucketKey * MS_PER_4_WEEKS);
    const snapshots = entries.map(entry => entry.indicators);
    const averaged = averageIndicatorSnapshots(snapshots);
    const label = formatDateLabel(bucketStart, 'month');
    return { date: bucketStart, indicators: averaged, label };
}

function aggregateBy4WeekBuckets(
    history: MacroHistoryEntry[],
    startDate: Date,
    endDate: Date
): AggregatedDataPoint[] {
    const filtered = filterHistoryByDateRange(history, startDate, endDate);
    if (filtered.length === 0) return [];
    const buckets = groupEntriesBy4WeekBuckets(filtered);
    const sortedKeys = Array.from(buckets.keys()).sort((a, b) => a - b);
    return sortedKeys.map(key => map4WeekBucketToDataPoint(key, buckets.get(key)!));
}

function getHalfYearKey(date: Date): number {
    return date.getFullYear() * 2 + Math.floor(date.getMonth() / 6);
}

function groupEntriesByHalfYear(entries: MacroHistoryEntry[]): Map<number, MacroHistoryEntry[]> {
    const groups = new Map<number, MacroHistoryEntry[]>();
    for (const entry of entries) {
        const key = getHalfYearKey(toEntryDate(entry));
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key)!.push(entry);
    }
    return groups;
}

/**
 * Use the earliest snapshot in the half-year so the 5-year chart shows price at start of each 6-month period.
 */
function mapHalfYearGroupToDataPoint(
    key: number,
    entries: MacroHistoryEntry[]
): AggregatedDataPoint {
    const sorted = [...entries].sort(
        (a, b) => toEntryDate(a).getTime() - toEntryDate(b).getTime()
    );
    const first = sorted[0];
    const year = Math.floor(key / 2);
    const month = (key % 2) * 6;
    const periodStart = new Date(year, month, 1);
    const label = formatDateLabel(periodStart, 'halfYear');
    return { date: periodStart, indicators: first.indicators, label };
}

function aggregateHalfYearlyData(
    history: MacroHistoryEntry[],
    startDate: Date,
    endDate: Date
): AggregatedDataPoint[] {
    const filtered = filterHistoryByDateRange(history, startDate, endDate);
    if (filtered.length === 0) return [];
    const halfYearGroups = groupEntriesByHalfYear(filtered);
    const points = Array.from(halfYearGroups.entries()).map(([key, entries]) =>
        mapHalfYearGroupToDataPoint(key, entries)
    );
    return sortByDate(points);
}

function getYearFromEntry(entry: MacroHistoryEntry): number {
    return toEntryDate(entry).getFullYear();
}

function groupEntriesByYear(entries: MacroHistoryEntry[]): Map<number, MacroHistoryEntry[]> {
    const groups = new Map<number, MacroHistoryEntry[]>();
    for (const entry of entries) {
        const year = getYearFromEntry(entry);
        if (!groups.has(year)) groups.set(year, []);
        const list = groups.get(year)!;
        list.push(entry);
    }
    return groups;
}

/**
 * Use the earliest snapshot in the year so the 5-year chart shows price at start of each year
 * (e.g. game start Feb 2026 = $80k), not the year-average which would overstate the first point.
 */
function mapYearGroupToDataPoint(
    year: number,
    entries: MacroHistoryEntry[]
): AggregatedDataPoint {
    const sorted = [...entries].sort(
        (a, b) => toEntryDate(a).getTime() - toEntryDate(b).getTime()
    );
    const first = sorted[0];
    const yearStart = new Date(year, 0, 1);
    const label = formatDateLabel(yearStart, 'year');
    return { date: yearStart, indicators: first.indicators, label };
}

function aggregateYearlyData(
    history: MacroHistoryEntry[],
    startDate: Date,
    endDate: Date
): AggregatedDataPoint[] {
    const filtered = filterHistoryByDateRange(history, startDate, endDate);
    if (filtered.length === 0) return [];
    const yearlyGroups = groupEntriesByYear(filtered);
    const points = Array.from(yearlyGroups.entries()).map(([year, entries]) =>
        mapYearGroupToDataPoint(year, entries)
    );
    return sortByDate(points);
}

interface SnapshotSum {
    gdpGrowthRate: number;
    globalGdp: number;
    globalGdpBtc: number;
    energyThroughputTwPerDay: number;
    medianHomePriceBtc: number;
    inflationRate: number;
    unemploymentRate: number;
    interestRate: number;
    debtToGdp: number;
    marketSentiment: number;
    bitcoinAdoption: number;
    fiatConfidence: number;
    btcDeflationRate: number;
    aiWorkforcePercentage: number;
    assetPrices: {
        stockIndex: number;
        bondIndex: number;
        gold: number;
        bitcoin: number;
        realEstate: number;
    };
}

function initialSum(): SnapshotSum {
    return {
        gdpGrowthRate: 0,
        globalGdp: 0,
        globalGdpBtc: 0,
        energyThroughputTwPerDay: 0,
        medianHomePriceBtc: 0,
        inflationRate: 0,
        unemploymentRate: 0,
        interestRate: 0,
        debtToGdp: 0,
        marketSentiment: 0,
        bitcoinAdoption: 0,
        fiatConfidence: 0,
        btcDeflationRate: 0,
        aiWorkforcePercentage: 0,
        assetPrices: {
            stockIndex: 0,
            bondIndex: 0,
            gold: 0,
            bitcoin: 0,
            realEstate: 0
        }
    };
}

function addSnapshotToSum(acc: SnapshotSum, snap: MacroHistorySnapshot): SnapshotSum {
    const prices = snap.assetPrices;
    const accPrices = acc.assetPrices;
    return {
        gdpGrowthRate: acc.gdpGrowthRate + snap.gdpGrowthRate,
        globalGdp: acc.globalGdp + (snap.globalGdp ?? 100_000_000_000_000),
        globalGdpBtc: acc.globalGdpBtc + (snap.globalGdpBtc ?? 0),
        energyThroughputTwPerDay: acc.energyThroughputTwPerDay + (snap.energyThroughputTwPerDay ?? 0),
        medianHomePriceBtc: acc.medianHomePriceBtc + (snap.medianHomePriceBtc ?? 0),
        inflationRate: acc.inflationRate + snap.inflationRate,
        unemploymentRate: acc.unemploymentRate + snap.unemploymentRate,
        interestRate: acc.interestRate + snap.interestRate,
        debtToGdp: acc.debtToGdp + (snap.debtToGdp ?? 0),
        marketSentiment: acc.marketSentiment + snap.marketSentiment,
        bitcoinAdoption: acc.bitcoinAdoption + snap.bitcoinAdoption,
        fiatConfidence: acc.fiatConfidence + snap.fiatConfidence,
        btcDeflationRate: acc.btcDeflationRate + snap.btcDeflationRate,
        aiWorkforcePercentage: acc.aiWorkforcePercentage + (snap.aiWorkforcePercentage ?? 0),
        assetPrices: {
            stockIndex: accPrices.stockIndex + (prices?.stockIndex || 0),
            bondIndex: accPrices.bondIndex + (prices?.bondIndex || 0),
            gold: accPrices.gold + (prices?.gold || 0),
            bitcoin: accPrices.bitcoin + (prices?.bitcoin || 0),
            realEstate: accPrices.realEstate + (prices?.realEstate || 0)
        }
    };
}

function buildAveragedSnapshot(
    sum: SnapshotSum,
    count: number,
    lastSnapshot: MacroHistorySnapshot
): MacroHistorySnapshot {
    const lastPrices = lastSnapshot.assetPrices;
    return {
        gdpGrowthRate: sum.gdpGrowthRate / count,
        globalGdp: lastSnapshot.globalGdp ?? 100_000_000_000_000,
        globalGdpBtc: lastSnapshot.globalGdpBtc,
        energyThroughputTwPerDay: lastSnapshot.energyThroughputTwPerDay,
        medianHomePriceBtc: lastSnapshot.medianHomePriceBtc,
        inflationRate: sum.inflationRate / count,
        unemploymentRate: sum.unemploymentRate / count,
        interestRate: sum.interestRate / count,
        debtToGdp: sum.debtToGdp / count,
        marketSentiment: sum.marketSentiment / count,
        bitcoinAdoption: sum.bitcoinAdoption / count,
        fiatConfidence: sum.fiatConfidence / count,
        btcDeflationRate: sum.btcDeflationRate / count,
        aiWorkforcePercentage: sum.aiWorkforcePercentage / count,
        assetPrices: {
            stockIndex: lastPrices?.stockIndex ?? 0,
            bondIndex: lastPrices?.bondIndex ?? 0,
            gold: lastPrices?.gold ?? 0,
            bitcoin: lastPrices?.bitcoin ?? 0,
            realEstate: lastPrices?.realEstate ?? 0
        },
        companySharePrices: lastSnapshot.companySharePrices ?? {}
    };
}

export function averageIndicatorSnapshots(snapshots: MacroHistorySnapshot[]): MacroHistorySnapshot {
    if (snapshots.length === 0) throw new Error('Cannot average empty snapshots array');
    const sum = snapshots.reduce(addSnapshotToSum, initialSum());
    const count = snapshots.length;
    const lastIndex = snapshots.length - 1;
    const lastSnapshot = snapshots[lastIndex];
    return buildAveragedSnapshot(sum, count, lastSnapshot);
}

function getWeekStart(date: Date): Date {
    const copy = new Date(date);
    const day = copy.getDay();
    const diff = copy.getDate() - day;
    copy.setDate(diff);
    return copy;
}

function getWeekNumber(date: Date): number {
    const utc = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = utc.getUTCDay() || 7;
    utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
    const daysDiff = (utc.getTime() - yearStart.getTime()) / 86400000 + 1;
    return Math.ceil(daysDiff / 7);
}

function formatDateLabel(date: Date, granularity: 'day' | 'week' | 'month' | 'year' | 'halfYear'): string {
    if (granularity === 'day') return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    if (granularity === 'week') return `Week ${getWeekNumber(date)}`;
    if (granularity === 'month') return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    if (granularity === 'year') return date.getFullYear().toString();
    if (granularity === 'halfYear') return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    const exhaustive: never = granularity;
    throw new Error(`Unknown granularity: ${exhaustive}`);
}
