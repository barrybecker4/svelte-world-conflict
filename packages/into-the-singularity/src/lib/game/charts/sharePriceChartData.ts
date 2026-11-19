import type { AggregatedDataPoint } from '#lib/game/macro/macroHistory.js';
import { collapseDualAxisDatasetsIfSingleUnit } from '#lib/game/charts/dualAxisCollapse.js';
import type { Dataset } from '#lib/game/charts/chartViewTypes.js';
import { getStartOfYearSharePrice, getValidPositiveNumber } from './sharePriceChartNormalization';
import {
    buildFallbackSharePricePoints,
    buildHistoricalSharePricePoints,
    buildHistoricalSharePricePointsDual
} from './sharePriceChartSeries';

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
    datasets: Dataset[];
}

const SHARE_PRICE_CHART_COLOR = '#3b82f6';
const SHARE_PRICE_LABEL = 'Share Price';

function toChartResult(data: number[], labels: string[]): SharePriceChartResult {
    if (data.length === 0 || labels.length === 0) return { labels: [], datasets: [] };
    return {
        labels,
        datasets: [{ label: SHARE_PRICE_LABEL, data, color: SHARE_PRICE_CHART_COLOR }]
    };
}

function appendCurrentSharePrice(labels: string[], data: number[], currentPrice: number | null): SharePriceChartResult {
    if (currentPrice === null) return toChartResult(data, labels);
    const labelsWithCurrent = [...labels, 'Current'];
    const dataWithCurrent = [...data, currentPrice];
    return toChartResult(dataWithCurrent, labelsWithCurrent);
}

function fallbackSharePriceChartResult(
    currentPrice: number | null,
    startOfYearPrice: number | null
): SharePriceChartResult {
    const fallbackPoints = buildFallbackSharePricePoints(currentPrice, startOfYearPrice);
    const labels = fallbackPoints.map(point => point.label);
    const data = fallbackPoints.map(point => point.price);
    return toChartResult(data, labels);
}

function tryDualAxisSharePriceChart(
    companyId: string,
    historyData: AggregatedDataPoint[],
    bitcoinStandardTransitionDate: Date | string,
    currentPrice: number | null
): SharePriceChartResult | null {
    const dual = buildHistoricalSharePricePointsDual({
        companyId,
        historyData,
        bitcoinStandardTransitionDate,
        currentPriceBtc: currentPrice
    });
    if (dual.labels.length === 0) return null;
    return {
        labels: dual.labels,
        datasets: collapseDualAxisDatasetsIfSingleUnit([
            {
                label: 'Share Price ($)',
                data: dual.usdData,
                color: SHARE_PRICE_CHART_COLOR,
                yAxisID: 'y'
            },
            {
                label: 'Share Price (₿)',
                data: dual.btcData,
                color: SHARE_PRICE_CHART_COLOR,
                yAxisID: 'y1'
            }
        ])
    };
}

export function buildSharePriceChartData(params: SharePriceChartParams): SharePriceChartResult {
    const { historyData, selectedCompany, btcPerDollarAtTransition, bitcoinStandardTransitionDate } = params;
    const currentPrice = getValidPositiveNumber(selectedCompany.sharePrice);
    const startOfYearPrice = getStartOfYearSharePrice(
        selectedCompany.valuationAtStartOfYear,
        selectedCompany.sharesOutstanding
    );

    const useDualAxis =
        btcPerDollarAtTransition != null &&
        (btcPerDollarAtTransition ?? 0) > 0 &&
        bitcoinStandardTransitionDate != null &&
        historyData.length > 0;

    if (useDualAxis && bitcoinStandardTransitionDate != null) {
        const dualResult = tryDualAxisSharePriceChart(
            selectedCompany.id,
            historyData,
            bitcoinStandardTransitionDate,
            currentPrice
        );
        if (dualResult !== null) return dualResult;
    }

    if (historyData.length === 0) {
        return fallbackSharePriceChartResult(currentPrice, startOfYearPrice);
    }

    const historicalPoints = buildHistoricalSharePricePoints({
        companyId: selectedCompany.id,
        historyData,
        btcPerDollarAtTransition,
        bitcoinStandardTransitionDate
    });

    if (historicalPoints.length === 0) {
        return fallbackSharePriceChartResult(currentPrice, startOfYearPrice);
    }

    const labels = historicalPoints.map(point => point.label);
    const data = historicalPoints.map(point => point.price);
    return appendCurrentSharePrice(labels, data, currentPrice);
}
