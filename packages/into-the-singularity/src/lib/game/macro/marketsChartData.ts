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

export function buildAllMarketChartDatas(
    chartHistoryData: AggregatedDataPoint[],
    macro: MacroState | null | undefined,
    chartLabelsWithNow: string[]
): Record<AssetPriceKey, ChartDataWithLabels> {
    const hasMacro = !!macro;
    const result = {} as Record<AssetPriceKey, ChartDataWithLabels>;
    for (const key of ASSET_KEYS) {
        const currentPrice = getCurrentPriceForAsset(macro, key);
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
    return result;
}
