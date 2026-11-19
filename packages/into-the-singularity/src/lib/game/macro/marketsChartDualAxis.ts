import type { AggregatedDataPoint } from './macroHistory';
import type { Dataset } from '#lib/game/charts/chartViewTypes.js';
import type { AssetPriceKey } from './marketsChartAssets';

export function buildDualAxisAssetDatasets(
    assetKey: AssetPriceKey,
    chartHistoryData: AggregatedDataPoint[],
    transitionDate: Date,
    currentPrice: number,
    hasMacro: boolean,
    color: string,
    assetLabel: string,
    btcPerDollarAtTransition: number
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

    const usdData: (number | null)[] = [];
    const btcData: (number | null)[] = [];
    const convertedBtcValue =
        firstPostTransitionIndex !== null && lastUsdValue !== null && btcPerDollarAtTransition > 0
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
                firstPostTransitionIndex > 0 &&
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
