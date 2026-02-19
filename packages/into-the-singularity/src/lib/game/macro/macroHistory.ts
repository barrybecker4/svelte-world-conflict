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
    return deserializeDate(entry.date as Date | string | undefined);
}

/**
 * Filter history entries to those within the date range (inclusive).
 */
export function filterHistoryByDateRange(
    history: MacroHistoryEntry[],
    startDate: Date,
    endDate: Date
): MacroHistoryEntry[] {
    return history.filter(entry => {
        const d = toEntryDate(entry);
        return d >= startDate && d <= endDate;
    });
}

/**
 * Get history data for a specific time period
 */
export function getHistoryForPeriod(
    history: MacroHistoryEntry[],
    period: TimePeriod,
    currentDate: Date
): AggregatedDataPoint[] {
    if (history.length === 0) return [];

    const endDate = new Date(currentDate);
    let startDate: Date;

    switch (period) {
        case 'week':
            startDate = new Date(endDate);
            startDate.setDate(startDate.getDate() - 7);
            return aggregateDailyData(history, startDate, endDate);
        case 'month':
            startDate = new Date(endDate);
            startDate.setDate(startDate.getDate() - 30);
            return aggregateDailyData(history, startDate, endDate);
        case 'year':
            startDate = new Date(endDate);
            startDate.setFullYear(startDate.getFullYear() - 1);
            return aggregateWeeklyData(history, startDate, endDate);
        case '5years': {
            const fiveYearsAgo = new Date(endDate);
            fiveYearsAgo.setFullYear(fiveYearsAgo.getFullYear() - 5);
            const earliestDate = history.reduce(
                (earliest, entry) => (toEntryDate(entry) < earliest ? toEntryDate(entry) : earliest),
                toEntryDate(history[0])
            );
            startDate = fiveYearsAgo > earliestDate ? fiveYearsAgo : earliestDate;
            return aggregateMonthlyData(history, startDate, endDate);
        }
        default: {
            const _exhaustive: never = period;
            throw new Error(`Unknown period: ${_exhaustive}`);
        }
    }
}

/**
 * Aggregate daily data points for last month
 */
function aggregateDailyData(history: MacroHistoryEntry[], startDate: Date, endDate: Date): AggregatedDataPoint[] {
    const filtered = filterHistoryByDateRange(history, startDate, endDate);
    return filtered.map(entry => {
        const entryDate = toEntryDate(entry);
        return {
            date: entryDate,
            indicators: entry.indicators,
            label: formatDateLabel(entryDate, 'day')
        };
    });
}

/**
 * Aggregate weekly data points for last year
 * Groups data by week and averages values
 */
function aggregateWeeklyData(history: MacroHistoryEntry[], startDate: Date, endDate: Date): AggregatedDataPoint[] {
    const filtered = filterHistoryByDateRange(history, startDate, endDate);
    if (filtered.length === 0) return [];

    const weeklyGroups = new Map<string, MacroHistoryEntry[]>();
    for (const entry of filtered) {
        const weekStart = getWeekStart(toEntryDate(entry));
        const weekKey = weekStart.toISOString().split('T')[0];
        if (!weeklyGroups.has(weekKey)) weeklyGroups.set(weekKey, []);
        weeklyGroups.get(weekKey)!.push(entry);
    }

    const aggregated: AggregatedDataPoint[] = [];
    for (const [weekKey, entries] of weeklyGroups.entries()) {
        const weekStart = new Date(weekKey);
        const averaged = averageIndicatorSnapshots(entries.map(e => e.indicators));
        aggregated.push({
            date: weekStart,
            indicators: averaged,
            label: formatDateLabel(weekStart, 'week')
        });
    }

    // Sort by date
    aggregated.sort((a, b) => a.date.getTime() - b.date.getTime());
    return aggregated;
}

/**
 * Aggregate monthly data points for last 5 years
 * Groups data by month and averages values
 */
function aggregateMonthlyData(history: MacroHistoryEntry[], startDate: Date, endDate: Date): AggregatedDataPoint[] {
    const filtered = filterHistoryByDateRange(history, startDate, endDate);
    if (filtered.length === 0) return [];

    const monthlyGroups = new Map<string, MacroHistoryEntry[]>();
    for (const entry of filtered) {
        const entryDate = toEntryDate(entry);
        const monthKey = `${entryDate.getFullYear()}-${String(entryDate.getMonth() + 1).padStart(2, '0')}`;
        if (!monthlyGroups.has(monthKey)) monthlyGroups.set(monthKey, []);
        monthlyGroups.get(monthKey)!.push(entry);
    }

    const aggregated: AggregatedDataPoint[] = [];
    for (const [monthKey, entries] of monthlyGroups.entries()) {
        const [year, month] = monthKey.split('-').map(Number);
        const monthStart = new Date(year, month - 1, 1);
        const averaged = averageIndicatorSnapshots(entries.map(e => e.indicators));
        aggregated.push({
            date: monthStart,
            indicators: averaged,
            label: formatDateLabel(monthStart, 'month')
        });
    }

    // Sort by date
    aggregated.sort((a, b) => a.date.getTime() - b.date.getTime());
    return aggregated;
}

/**
 * Average multiple indicator snapshots.
 * For companySharePrices, uses the last (closing) value per company rather than averaging.
 * Throws if snapshots array is empty.
 */
export function averageIndicatorSnapshots(snapshots: MacroHistorySnapshot[]): MacroHistorySnapshot {
    if (snapshots.length === 0) {
        throw new Error('Cannot average empty snapshots array');
    }

    const sum = snapshots.reduce(
        (acc, snap) => ({
            gdpGrowthRate: acc.gdpGrowthRate + snap.gdpGrowthRate,
            globalGdp: acc.globalGdp + (snap.globalGdp ?? 100_000_000_000_000),
            inflationRate: acc.inflationRate + snap.inflationRate,
            unemploymentRate: acc.unemploymentRate + snap.unemploymentRate,
            interestRate: acc.interestRate + snap.interestRate,
            marketSentiment: acc.marketSentiment + snap.marketSentiment,
            bitcoinAdoption: acc.bitcoinAdoption + snap.bitcoinAdoption,
            fiatConfidence: acc.fiatConfidence + snap.fiatConfidence,
            btcDeflationRate: acc.btcDeflationRate + snap.btcDeflationRate,
            aiWorkforcePercentage: acc.aiWorkforcePercentage + (snap.aiWorkforcePercentage ?? 0),
            assetPrices: {
                stockIndex: acc.assetPrices.stockIndex + (snap.assetPrices?.stockIndex || 0),
                bondIndex: acc.assetPrices.bondIndex + (snap.assetPrices?.bondIndex || 0),
                gold: acc.assetPrices.gold + (snap.assetPrices?.gold || 0),
                bitcoin: acc.assetPrices.bitcoin + (snap.assetPrices?.bitcoin || 0),
                realEstate: acc.assetPrices.realEstate + (snap.assetPrices?.realEstate || 0)
            }
        }),
        {
            gdpGrowthRate: 0,
            globalGdp: 0,
            inflationRate: 0,
            unemploymentRate: 0,
            interestRate: 0,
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
        }
    );

    const count = snapshots.length;
    const lastSnapshot = snapshots[snapshots.length - 1];
    // Use end-of-period value for globalGdp and asset prices (level/stock variables), not average
    const globalGdp = lastSnapshot.globalGdp ?? 100_000_000_000_000;
    const assetPrices = lastSnapshot.assetPrices;
    return {
        gdpGrowthRate: sum.gdpGrowthRate / count,
        globalGdp,
        inflationRate: sum.inflationRate / count,
        unemploymentRate: sum.unemploymentRate / count,
        interestRate: sum.interestRate / count,
        marketSentiment: sum.marketSentiment / count,
        bitcoinAdoption: sum.bitcoinAdoption / count,
        fiatConfidence: sum.fiatConfidence / count,
        btcDeflationRate: sum.btcDeflationRate / count,
        aiWorkforcePercentage: sum.aiWorkforcePercentage / count,
        assetPrices: {
            stockIndex: assetPrices?.stockIndex ?? 0,
            bondIndex: assetPrices?.bondIndex ?? 0,
            gold: assetPrices?.gold ?? 0,
            bitcoin: assetPrices?.bitcoin ?? 0,
            realEstate: assetPrices?.realEstate ?? 0
        },
        companySharePrices: lastSnapshot.companySharePrices ?? {}
    };
}

/**
 * Get the start of the week (Sunday) for a given date
 */
function getWeekStart(date: Date): Date {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day; // Subtract days to get to Sunday
    return new Date(d.setDate(diff));
}

/**
 * Format date label based on granularity
 */
function formatDateLabel(date: Date, granularity: 'day' | 'week' | 'month'): string {
    switch (granularity) {
        case 'day':
            return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        case 'week':
            return `Week ${getWeekNumber(date)}`;
        case 'month':
            return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    }
}

/**
 * Get week number in year (1-52/53)
 */
function getWeekNumber(date: Date): number {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}
