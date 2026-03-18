import type { AggregatedDataPoint } from './macroHistory';
import type { MacroState } from '$lib/game/types';
import type { Dataset } from 'shared-ui';

export function getChartLabelsWithNow(
    historyData: AggregatedDataPoint[],
    hasMacro: boolean
): string[] {
    const labels = historyData.map((d) => d.label);
    if (!hasMacro) return labels;
    return [...labels, 'Now'];
}

export const MARKET_TIME_SERIES_CHART_HEIGHT_PX = 160;

export const CHART_COLORS: Record<AssetPriceKey, string> = {
    stockIndex: '#3b82f6',
    bondIndex: '#10b981',
    gold: '#f59e0b',
    bitcoin: '#f97316',
    realEstate: '#8b5cf6'
};

export const ASSET_LABELS: Record<AssetPriceKey, string> = {
    stockIndex: 'Stock Index',
    bondIndex: 'Bond Index',
    gold: 'Gold (oz)',
    bitcoin: 'Bitcoin',
    realEstate: 'Real Estate'
};

export type AssetPriceKey = 'stockIndex' | 'bondIndex' | 'gold' | 'bitcoin' | 'realEstate';

export const ASSET_KEYS: AssetPriceKey[] = [
    'stockIndex',
    'bondIndex',
    'gold',
    'bitcoin',
    'realEstate'
];

export function historyPricesForAsset(
    history: AggregatedDataPoint[],
    assetKey: AssetPriceKey,
    currentPrice: number
): number[] {
    return history.map((d) => {
        const assetPrices = d.indicators.assetPrices;
        const price = assetPrices ? assetPrices[assetKey] : undefined;
        return price != null && price > 0 ? price : currentPrice;
    });
}

export function appendCurrentPrice(
    prices: number[],
    current: number | undefined,
    hasMacro: boolean
): number[] {
    if (!hasMacro || current == null) return prices;
    return [...prices, current];
}

function getCurrentPriceForAsset(
    macro: MacroState | null | undefined,
    assetKey: AssetPriceKey
): number {
    const prices = macro?.assetPrices;
    if (!prices) return 0;
    const value = prices[assetKey];
    return value ?? 0;
}

export function buildAssetChartDataset(
    assetKey: AssetPriceKey,
    chartHistoryData: AggregatedDataPoint[],
    currentPrice: number,
    hasMacro: boolean,
    color: string,
    label: string
): Dataset {
    const prices = historyPricesForAsset(chartHistoryData, assetKey, currentPrice);
    const data = appendCurrentPrice(prices, currentPrice, hasMacro);
    return { label, data, color };
}

export interface ChartDataWithLabels {
    labels: string[];
    datasets: Dataset[];
}

function getTransitionDate(macro: MacroState | null | undefined): Date | null {
    if (!macro?.bitcoinStandardTransitionDate) return null;
    const d = macro.bitcoinStandardTransitionDate;
    return d instanceof Date ? d : new Date(d as unknown as string);
}

/** Pre-transition USD value for an asset from macro (used when chart has no pre-transition history). */
function getFallbackLastUsdFromMacro(
    macro: MacroState | null | undefined,
    assetKey: AssetPriceKey,
    btcPerDollarAtTransition: number
): number | null {
    if (!macro || btcPerDollarAtTransition <= 0) return null;
    switch (assetKey) {
        case 'stockIndex':
            return macro.initialStockIndex ?? null;
        case 'gold':
            return macro.initialGoldPrice ?? null;
        case 'realEstate':
            return macro.initialRealEstateIndex ?? null;
        case 'bondIndex': {
            const btc = macro.assetPricesAtBtcTransition?.bondIndex;
            if (btc != null && btc > 0) return btc / btcPerDollarAtTransition;
            return null;
        }
        case 'bitcoin':
            return null;
    }
}

/** When under Bitcoin standard with transition date, build USD (left) and BTC (right) series with a break at transition. */
function buildDualAxisAssetDatasets(
    assetKey: AssetPriceKey,
    chartHistoryData: AggregatedDataPoint[],
    transitionDate: Date,
    currentPrice: number,
    hasMacro: boolean,
    color: string,
    assetLabel: string,
    btcPerDollarAtTransition: number,
    macro: MacroState | null | undefined
): Dataset[] {
    let lastUsdValue: number | null = null;
    let firstPostTransitionIndex: number | null = null;

    for (let i = 0; i < chartHistoryData.length; i++) {
        const point = chartHistoryData[i];
        const price = point.indicators.assetPrices?.[assetKey];
        if (point.date < transitionDate) {
            if (price != null && price > 0) lastUsdValue = price;
        } else if (firstPostTransitionIndex === null) {
            firstPostTransitionIndex = i;
            break;
        }
    }

    if (lastUsdValue === null && btcPerDollarAtTransition > 0) {
        lastUsdValue = getFallbackLastUsdFromMacro(macro, assetKey, btcPerDollarAtTransition);
    }

    const usdData: (number | null)[] = [];
    const btcData: (number | null)[] = [];
    const convertedBtcValue =
        firstPostTransitionIndex !== null &&
        lastUsdValue !== null &&
        btcPerDollarAtTransition > 0
            ? lastUsdValue * btcPerDollarAtTransition
            : null;

    for (let i = 0; i < chartHistoryData.length; i++) {
        const point = chartHistoryData[i];
        const price = point.indicators.assetPrices?.[assetKey];
        const hasPrice = price != null && price > 0;
        if (point.date < transitionDate) {
            usdData.push(hasPrice ? price : null);
            btcData.push(null);
        } else {
            usdData.push(null);
            const btcValue =
                i === firstPostTransitionIndex &&
                convertedBtcValue !== null &&
                assetKey !== 'bitcoin'
                    ? convertedBtcValue
                    : hasPrice
                      ? price
                      : null;
            btcData.push(btcValue);
        }
    }
    if (hasMacro) {
        usdData.push(null);
        btcData.push(currentPrice);
    }
    return [
        {
            label: `${assetLabel} ($)`,
            data: usdData,
            color,
            yAxisID: 'y'
        },
        {
            label: `${assetLabel} (₿)`,
            data: btcData,
            color,
            yAxisID: 'y1'
        }
    ];
}

export function buildAllMarketChartDatas(
    chartHistoryData: AggregatedDataPoint[],
    macro: MacroState | null | undefined,
    chartLabelsWithNow: string[]
): Record<AssetPriceKey, ChartDataWithLabels> {
    const hasMacro = !!macro;
    const transitionDate = getTransitionDate(macro);
    const useDualAxis =
        hasMacro &&
        macro?.monetaryStandard === 'bitcoin' &&
        transitionDate != null &&
        (macro?.btcPerDollarAtTransition ?? 0) > 0;

    const result = {} as Record<AssetPriceKey, ChartDataWithLabels>;
    for (const key of ASSET_KEYS) {
        const currentPrice = getCurrentPriceForAsset(macro, key);
        if (useDualAxis) {
            const btcPerDollar = macro?.btcPerDollarAtTransition ?? 0;
            result[key] = {
                labels: chartLabelsWithNow,
                datasets: buildDualAxisAssetDatasets(
                    key,
                    chartHistoryData,
                    transitionDate,
                    currentPrice,
                    hasMacro,
                    CHART_COLORS[key],
                    ASSET_LABELS[key],
                    btcPerDollar,
                    macro
                )
            };
        } else {
            const dataset = buildAssetChartDataset(
                key,
                chartHistoryData,
                currentPrice,
                hasMacro,
                CHART_COLORS[key],
                ASSET_LABELS[key]
            );
            result[key] = {
                labels: chartLabelsWithNow,
                datasets: [dataset]
            };
        }
    }
    return result;
}
