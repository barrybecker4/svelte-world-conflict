import type { AggregatedDataPoint } from './macroHistory';
import type { MacroState } from '#lib/game/types.js';
import { collapseDualAxisDatasetsIfSingleUnit } from '#lib/game/charts/dualAxisCollapse.js';
import type { Dataset } from '#lib/game/charts/chartViewTypes.js';
import { parseMacroTransitionDate } from './bitcoinStandardTransitionDate';
import { buildDualAxisAssetDatasets } from './marketsChartDualAxis';
import { ASSET_KEYS, ASSET_LABELS, CHART_COLORS, type AssetPriceKey } from './marketsChartAssets';

export {
    ASSET_KEYS,
    ASSET_LABELS,
    CHART_COLORS,
    type AssetPriceKey,
    type MarketChartColorKey
} from './marketsChartAssets';

export function getChartLabelsWithNow(historyData: AggregatedDataPoint[], hasMacro: boolean): string[] {
    const labels = historyData.map(d => d.label);
    if (!hasMacro) return labels;
    return [...labels, 'Now'];
}

export const MARKET_TIME_SERIES_CHART_HEIGHT_PX = 160;

export function historyPricesForAsset(
    history: AggregatedDataPoint[],
    assetKey: AssetPriceKey,
    currentPrice: number
): number[] {
    return history.map(d => {
        const assetPrices = d.indicators.assetPrices;
        const price = assetPrices ? assetPrices[assetKey] : undefined;
        return price != null && price > 0 ? price : currentPrice;
    });
}

export function appendCurrentPrice(prices: number[], current: number | undefined, hasMacro: boolean): number[] {
    if (!hasMacro || current == null) return prices;
    return [...prices, current];
}

function getCurrentPriceForAsset(macro: MacroState | null | undefined, assetKey: AssetPriceKey): number {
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
    const transitionDate = parseMacroTransitionDate(macro);
    const useDualAxis =
        hasMacro &&
        macro?.monetaryStandard === 'bitcoin' &&
        transitionDate != null &&
        (macro?.btcPerDollarAtTransition ?? 0) > 0;

    const result = {} as Record<AssetPriceKey, ChartDataWithLabels>;
    for (const key of ASSET_KEYS) {
        const currentPrice = getCurrentPriceForAsset(macro, key);
        if (useDualAxis && transitionDate) {
            const btcPerDollar = macro?.btcPerDollarAtTransition ?? 0;
            result[key] = {
                labels: chartLabelsWithNow,
                datasets: collapseDualAxisDatasetsIfSingleUnit(
                    buildDualAxisAssetDatasets(
                        key,
                        chartHistoryData,
                        transitionDate,
                        currentPrice,
                        hasMacro,
                        CHART_COLORS[key],
                        ASSET_LABELS[key],
                        btcPerDollar
                    )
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
