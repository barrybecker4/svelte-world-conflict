import type { AggregatedDataPoint } from '$lib/game/macro/macroHistory';
import { SHARES_OUTSTANDING } from '$lib/game/constants/gameConstants';
import { deserializeDate } from '$lib/game/utils/serializationUtils';

export interface SharePriceChartParams {
    historyData: AggregatedDataPoint[];
    selectedCompany: {
        id: string;
        sharePrice: number;
        sharesOutstanding: number;
        valuationAtStartOfYear: number;
    };
    /** When under Bitcoin standard: convert pre-transition (USD) history prices to BTC for a consistent chart. */
    btcPerDollarAtTransition?: number;
    /** When under Bitcoin standard: history points before this date are in USD and get converted. */
    bitcoinStandardTransitionDate?: Date | string | null;
}

export interface SharePriceChartResult {
    labels: string[];
    datasets: { label: string; data: number[]; color: string }[];
}

/**
 * Normalize a historical share price to BTC when we are under Bitcoin standard and the point is pre-transition.
 */
function toBtcIfPreTransition(
    price: number,
    pointDate: Date,
    btcPerDollarAtTransition: number,
    transitionDate: Date
): number {
    if (pointDate >= transitionDate || !Number.isFinite(price) || price <= 0) return price;
    return price * btcPerDollarAtTransition;
}

/**
 * Build share price chart data from persisted macro history.
 * Uses companySharePrices from each snapshot; forward-fills missing values (no synthetic backfill).
 * Under Bitcoin standard, pre-transition prices (USD) are converted to BTC so the chart uses one unit.
 */
export function buildSharePriceChartData(params: SharePriceChartParams): SharePriceChartResult {
    const { historyData, selectedCompany, btcPerDollarAtTransition, bitcoinStandardTransitionDate } = params;

    const transitionDate =
        bitcoinStandardTransitionDate != null && btcPerDollarAtTransition != null && btcPerDollarAtTransition > 0
            ? deserializeDate(bitcoinStandardTransitionDate as Date | string)
            : null;

    if (historyData.length === 0) {
        const startOfYearPrice =
            selectedCompany.valuationAtStartOfYear / (selectedCompany.sharesOutstanding || SHARES_OUTSTANDING);
        const currentPrice = selectedCompany.sharePrice;
        if (startOfYearPrice > 0 && currentPrice > 0) {
            return {
                labels: ['Start of Year', 'Current'],
                datasets: [{ label: 'Share Price', data: [startOfYearPrice, currentPrice], color: '#3b82f6' }]
            };
        }
        if (currentPrice > 0) {
            return {
                labels: ['Current'],
                datasets: [{ label: 'Share Price', data: [currentPrice], color: '#3b82f6' }]
            };
        }
        return { labels: [], datasets: [] };
    }

    const currentPrice = selectedCompany.sharePrice;
    if (currentPrice <= 0) return { labels: [], datasets: [] };

    const startOfYearPrice = selectedCompany.valuationAtStartOfYear / (selectedCompany.sharesOutstanding || SHARES_OUTSTANDING);
    const companyId = selectedCompany.id;
    const filteredPrices: number[] = [];
    let lastKnown = startOfYearPrice > 0 ? startOfYearPrice : currentPrice;

    for (const dataPoint of historyData) {
        const persisted = dataPoint.indicators?.companySharePrices?.[companyId];
        if (typeof persisted === 'number' && Number.isFinite(persisted) && persisted > 0) {
            const normalized =
                transitionDate != null && btcPerDollarAtTransition != null
                    ? toBtcIfPreTransition(persisted, dataPoint.date, btcPerDollarAtTransition, transitionDate)
                    : persisted;
            lastKnown = normalized;
            filteredPrices.push(normalized);
            continue;
        }
        filteredPrices.push(lastKnown);
    }

    if (filteredPrices.length > 0) filteredPrices[filteredPrices.length - 1] = currentPrice;

    const plainPrices = filteredPrices.map(p => {
        const num = Number(p);
        return Number.isFinite(num) && num > 0 ? num : 0;
    });
    const plainLabels = historyData.map(d => String(d.label));

    return {
        labels: plainLabels,
        datasets: [{ label: 'Share Price', data: plainPrices, color: '#3b82f6' }]
    };
}
