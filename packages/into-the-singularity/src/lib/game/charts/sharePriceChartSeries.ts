import type { AggregatedDataPoint } from '$lib/game/macro/macroHistory';
import { deserializeDate } from '$lib/game/utils/serializationUtils';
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

function getTransitionDate(
    bitcoinStandardTransitionDate?: Date | string | null
): Date | null {
    if (bitcoinStandardTransitionDate == null) return null;
    return deserializeDate(bitcoinStandardTransitionDate);
}

export interface SharePriceDualSeries {
    labels: string[];
    usdData: (number | null)[];
    btcData: (number | null)[];
}

/** Build USD (pre-transition) and BTC (post-transition) series with same labels; null = gap. */
export function buildHistoricalSharePricePointsDual(params: {
    companyId: string;
    historyData: AggregatedDataPoint[];
    bitcoinStandardTransitionDate?: Date | string | null;
    currentPriceBtc: number | null;
}): SharePriceDualSeries {
    const transitionDate = getTransitionDate(params.bitcoinStandardTransitionDate);
    if (transitionDate == null) {
        return { labels: [], usdData: [], btcData: [] };
    }
    const labels: string[] = [];
    const usdData: (number | null)[] = [];
    const btcData: (number | null)[] = [];
    for (const dataPoint of params.historyData) {
        const price = getPersistedSharePrice(dataPoint, params.companyId);
        labels.push(String(dataPoint.label));
        if (dataPoint.date < transitionDate) {
            usdData.push(price);
            btcData.push(null);
        } else {
            usdData.push(null);
            btcData.push(price);
        }
    }
    if (params.currentPriceBtc != null) {
        labels.push('Current');
        usdData.push(null);
        btcData.push(params.currentPriceBtc);
    }
    return { labels, usdData, btcData };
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
