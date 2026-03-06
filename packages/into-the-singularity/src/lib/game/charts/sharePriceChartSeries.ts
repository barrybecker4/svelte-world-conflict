import type { AggregatedDataPoint } from '$lib/game/macro/macroHistory';
import { normalizeHistoricalSharePrice } from './sharePriceChartNormalization';

export interface SharePriceSeriesPoint {
    label: string;
    price: number;
}

interface HistoricalSharePriceParams {
    companyId: string;
    historyData: AggregatedDataPoint[];
    btcPerDollarAtTransition?: number;
    bitcoinStandardTransitionDate?: Date | string | null;
}

function getPersistedSharePrice(dataPoint: AggregatedDataPoint, companyId: string): number | null {
    const sharePrices = dataPoint.indicators.companySharePrices;
    const persistedSharePrice = sharePrices[companyId];
    if (!Number.isFinite(persistedSharePrice) || persistedSharePrice <= 0) return null;
    return persistedSharePrice;
}

export function buildFallbackSharePricePoints(
    currentPrice: number | null,
    startOfYearPrice: number | null
): SharePriceSeriesPoint[] {
    if (startOfYearPrice !== null && currentPrice !== null) {
        return [
            { label: 'Start of Year', price: startOfYearPrice },
            { label: 'Current', price: currentPrice }
        ];
    }
    if (startOfYearPrice !== null) return [{ label: 'Start of Year', price: startOfYearPrice }];
    if (currentPrice !== null) return [{ label: 'Current', price: currentPrice }];
    return [];
}

export function buildHistoricalSharePricePoints(
    params: HistoricalSharePriceParams
): SharePriceSeriesPoint[] {
    const points: SharePriceSeriesPoint[] = [];
    let lastKnownPrice: number | null = null;

    for (const dataPoint of params.historyData) {
        const persistedSharePrice = getPersistedSharePrice(dataPoint, params.companyId);
        const normalizedPrice = normalizeHistoricalSharePrice(
            persistedSharePrice ?? 0,
            dataPoint.date,
            params.btcPerDollarAtTransition,
            params.bitcoinStandardTransitionDate
        );

        if (normalizedPrice !== null) {
            points.push({ label: String(dataPoint.label), price: normalizedPrice });
            lastKnownPrice = normalizedPrice;
            continue;
        }
        if (lastKnownPrice === null) continue;
        points.push({ label: String(dataPoint.label), price: lastKnownPrice });
    }

    return points;
}
